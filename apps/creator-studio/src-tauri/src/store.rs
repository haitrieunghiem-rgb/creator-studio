use crate::domain::{now_ms, CreateProjectInput, CreatorProject};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use thiserror::Error;
use uuid::Uuid;

#[path = "project_migration.rs"]
mod migration;

#[cfg(test)]
#[path = "test_support.rs"]
mod test_support;

static PROJECT_WRITE_MUTEX: Mutex<()> = Mutex::new(());

#[derive(Debug, Error)]
pub enum StoreError {
    #[error("Dữ liệu project không hợp lệ: {0}")]
    Invalid(String),
    #[error("Không thể truy cập {path}: {source}")]
    Io {
        path: PathBuf,
        source: std::io::Error,
    },
    #[error("Project JSON không hợp lệ tại {path}: {source}")]
    Json {
        path: PathBuf,
        source: serde_json::Error,
    },
    #[error("Project không đọc được tại {path}: {message}")]
    InvalidFile { path: PathBuf, message: String },
    #[error("Project {project_id} đã thay đổi (revision mong đợi {expected}, hiện tại {actual})")]
    Conflict {
        project_id: String,
        expected: u64,
        actual: u64,
    },
}

#[derive(Clone)]
pub struct ProjectStore {
    projects_root: PathBuf,
}

impl ProjectStore {
    pub fn new(projects_root: PathBuf) -> Self {
        Self { projects_root }
    }

    pub fn create(&self, input: CreateProjectInput) -> Result<CreatorProject, StoreError> {
        let project = CreatorProject::new(input).map_err(StoreError::Invalid)?;
        self.save(project)
    }

    pub fn save(&self, project: CreatorProject) -> Result<CreatorProject, StoreError> {
        let _guard = PROJECT_WRITE_MUTEX
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        let previous_revision = match self.load(&project.id) {
            Ok(current) => Some(current.updated_at_ms),
            Err(StoreError::Io { ref source, .. })
                if source.kind() == std::io::ErrorKind::NotFound =>
            {
                None
            }
            Err(error) => return Err(error),
        };
        self.write(project, previous_revision)
    }

    pub fn save_if_revision(
        &self,
        project: CreatorProject,
        expected_updated_at_ms: u64,
    ) -> Result<CreatorProject, StoreError> {
        let _guard = PROJECT_WRITE_MUTEX
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        let current = self.load(&project.id)?;
        if current.updated_at_ms != expected_updated_at_ms {
            return Err(StoreError::Conflict {
                project_id: project.id,
                expected: expected_updated_at_ms,
                actual: current.updated_at_ms,
            });
        }
        self.write(project, Some(current.updated_at_ms))
    }

    pub fn delete(&self, project_id: &str) -> Result<(), StoreError> {
        let _guard = PROJECT_WRITE_MUTEX
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        let project_dir = self.project_dir(project_id)?;
        match fs::remove_dir_all(&project_dir) {
            Ok(()) => Ok(()),
            Err(source) if source.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(source) => Err(StoreError::Io {
                path: project_dir,
                source,
            }),
        }
    }

    fn write(
        &self,
        mut project: CreatorProject,
        previous_revision: Option<u64>,
    ) -> Result<CreatorProject, StoreError> {
        project
            .stamp_current_input_hash()
            .map_err(StoreError::Invalid)?;
        project.validate().map_err(StoreError::Invalid)?;
        project.updated_at_ms = next_revision(previous_revision, now_ms());
        let project_dir = self.project_dir(&project.id)?;
        create_dir(&project_dir)?;
        backup_previous_version_once(&project_dir)?;
        let path = project_dir.join("project.json");
        let next_path = project_dir.join("project.next.json");
        let bytes = serde_json::to_vec_pretty(&project).map_err(|source| StoreError::Json {
            path: path.clone(),
            source,
        })?;
        write_synced(&next_path, &bytes)?;
        fs::copy(&next_path, &path).map_err(|source| StoreError::Io {
            path: path.clone(),
            source,
        })?;
        Ok(project)
    }

    pub fn list(&self) -> Result<Vec<CreatorProject>, StoreError> {
        if !self.projects_root.exists() {
            return Ok(Vec::new());
        }
        let mut projects = Vec::new();
        let entries = fs::read_dir(&self.projects_root).map_err(|source| StoreError::Io {
            path: self.projects_root.clone(),
            source,
        })?;
        for entry in entries {
            let entry = entry.map_err(|source| StoreError::Io {
                path: self.projects_root.clone(),
                source,
            })?;
            if entry
                .file_type()
                .map_err(|source| StoreError::Io {
                    path: entry.path(),
                    source,
                })?
                .is_dir()
            {
                let path = entry.path();
                match self.load_from_dir(&path) {
                    Ok(project) => projects.push(project),
                    Err(error) => eprintln!(
                        "[CreatorStudio] Bỏ qua project không đọc được tại {}: {error}",
                        path.display()
                    ),
                }
            }
        }
        projects.sort_by(|left, right| right.updated_at_ms.cmp(&left.updated_at_ms));
        Ok(projects)
    }

    pub fn load(&self, project_id: &str) -> Result<CreatorProject, StoreError> {
        let project_dir = self.project_dir(project_id)?;
        self.load_from_dir(&project_dir)
    }

    pub fn project_dir(&self, project_id: &str) -> Result<PathBuf, StoreError> {
        Uuid::parse_str(project_id)
            .map_err(|_| StoreError::Invalid("Project id không hợp lệ".to_owned()))?;
        Ok(self.projects_root.join(project_id))
    }

    fn load_from_dir(&self, project_dir: &Path) -> Result<CreatorProject, StoreError> {
        let canonical = project_dir.join("project.json");
        let next = project_dir.join("project.next.json");
        let mut first_error = None;
        for path in [&next, &canonical] {
            if !path.exists() {
                continue;
            }
            match self.load_from_path(path) {
                Ok(project) => return Ok(project),
                Err(error) => {
                    first_error.get_or_insert(error);
                }
            }
        }
        Err(first_error.unwrap_or_else(|| StoreError::Io {
            path: canonical,
            source: std::io::Error::new(
                std::io::ErrorKind::NotFound,
                "Không có bản project hợp lệ",
            ),
        }))
    }

    fn load_from_path(&self, path: &Path) -> Result<CreatorProject, StoreError> {
        let bytes = fs::read(path).map_err(|source| StoreError::Io {
            path: path.to_path_buf(),
            source,
        })?;
        migration::decode_project(&bytes)
            .map(|decoded| decoded.project)
            .map_err(|source| StoreError::InvalidFile {
                path: path.to_path_buf(),
                message: source.to_string(),
            })
    }
}

fn next_revision(previous: Option<u64>, wall_clock_ms: u64) -> u64 {
    previous.map_or(wall_clock_ms, |revision| {
        wall_clock_ms.max(revision.saturating_add(1))
    })
}

fn backup_previous_version_once(project_dir: &Path) -> Result<(), StoreError> {
    for source_path in [
        project_dir.join("project.next.json"),
        project_dir.join("project.json"),
    ] {
        let Ok(bytes) = fs::read(&source_path) else {
            continue;
        };
        let Some(
            version @ (crate::domain::LEGACY_PROJECT_SCHEMA_VERSION
            | crate::domain::PREVIOUS_PROJECT_SCHEMA_VERSION
            | crate::domain::WORKFLOW_PROJECT_SCHEMA_VERSION
            | crate::domain::LIBRARY_PROJECT_SCHEMA_VERSION),
        ) = migration::project_version(&bytes).ok()
        else {
            continue;
        };
        let backup = project_dir.join(format!("project.v{version}.json"));
        if backup.exists() {
            return Ok(());
        }
        return write_synced_create_new(&backup, &bytes);
    }
    Ok(())
}

fn write_synced(path: &Path, bytes: &[u8]) -> Result<(), StoreError> {
    let mut file = fs::File::create(path).map_err(|source| StoreError::Io {
        path: path.to_path_buf(),
        source,
    })?;
    file.write_all(bytes).map_err(|source| StoreError::Io {
        path: path.to_path_buf(),
        source,
    })?;
    file.sync_all().map_err(|source| StoreError::Io {
        path: path.to_path_buf(),
        source,
    })
}

fn write_synced_create_new(path: &Path, bytes: &[u8]) -> Result<(), StoreError> {
    let mut file = match fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(path)
    {
        Ok(file) => file,
        Err(source) if source.kind() == std::io::ErrorKind::AlreadyExists => return Ok(()),
        Err(source) => {
            return Err(StoreError::Io {
                path: path.to_path_buf(),
                source,
            })
        }
    };
    file.write_all(bytes).map_err(|source| StoreError::Io {
        path: path.to_path_buf(),
        source,
    })?;
    file.sync_all().map_err(|source| StoreError::Io {
        path: path.to_path_buf(),
        source,
    })
}

fn create_dir(path: &Path) -> Result<(), StoreError> {
    fs::create_dir_all(path).map_err(|source| StoreError::Io {
        path: path.to_path_buf(),
        source,
    })
}

#[cfg(test)]
mod tests {
    use super::test_support::TestDir;
    use super::*;
    use serde_json::json;

    fn test_root() -> TestDir {
        TestDir::new("creator-store-test")
    }

    #[test]
    fn create_save_list_round_trip() {
        let root = test_root();
        let store = ProjectStore::new(root.to_path_buf());
        let mut created = store
            .create(CreateProjectInput {
                name: "Video thử nghiệm".to_owned(),
                brief: "Tự dựng từ media có sẵn".to_owned(),
            })
            .expect("create project");
        created.replace_script_with_plain("Mở đầu ngắn rồi đi thẳng vào nội dung.");
        let saved = store.save(created).expect("save project");
        let listed = store.list().expect("list projects");

        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].id, saved.id);
        assert_eq!(listed[0].script, saved.script);
    }

    #[test]
    fn delete_removes_only_owned_project_data() {
        let root = test_root();
        let store = ProjectStore::new(root.join("projects"));
        let created = store
            .create(CreateProjectInput {
                name: "Project cần xóa".to_owned(),
                brief: "Media nguồn phải được giữ".to_owned(),
            })
            .expect("create project");
        let source = root.join("source.mp4");
        fs::write(&source, b"external source").expect("write external source");

        store.delete(&created.id).expect("delete project");

        assert!(!root.join("projects").join(&created.id).exists());
        assert_eq!(
            fs::read(source).expect("external source remains"),
            b"external source"
        );
        store
            .delete(&created.id)
            .expect("delete remains idempotent");
    }

    #[test]
    fn delete_rejects_invalid_project_id_without_touching_siblings() {
        let root = test_root();
        let projects_root = root.join("projects");
        let store = ProjectStore::new(projects_root.clone());
        let sentinel = root.join("sentinel.txt");
        fs::write(&sentinel, b"keep").expect("write sentinel");

        let error = store
            .delete("..\\sentinel.txt")
            .expect_err("reject traversal");

        assert!(error.to_string().contains("id không hợp lệ"));
        assert_eq!(fs::read(sentinel).expect("sentinel remains"), b"keep");
        assert!(!projects_root.exists());
    }

    #[test]
    fn project_dir_rejects_path_traversal() {
        let root = test_root();
        let store = ProjectStore::new(root.to_path_buf());
        let error = store
            .project_dir("..\\Creator")
            .expect_err("invalid id must fail");
        assert!(error.to_string().contains("id không hợp lệ"));
    }

    #[test]
    fn list_recovers_when_canonical_copy_is_corrupt() {
        let root = test_root();
        let store = ProjectStore::new(root.to_path_buf());
        let created = store
            .create(CreateProjectInput {
                name: "Project có recovery".to_owned(),
                brief: "Giữ bản next đã sync".to_owned(),
            })
            .expect("create project");
        fs::write(root.join(&created.id).join("project.json"), b"{ truncated")
            .expect("corrupt canonical fixture");

        let listed = store.list().expect("recover from next");
        assert_eq!(listed[0].id, created.id);
    }

    #[test]
    fn list_keeps_healthy_projects_when_one_directory_is_irrecoverably_corrupt() {
        let root = test_root();
        let store = ProjectStore::new(root.to_path_buf());
        let healthy = store
            .create(CreateProjectInput {
                name: "Project khỏe".to_owned(),
                brief: "Không bị project hỏng che mất".to_owned(),
            })
            .expect("create healthy project");
        let corrupt_dir = root.join(Uuid::new_v4().to_string());
        fs::create_dir_all(&corrupt_dir).expect("create corrupt project fixture");
        fs::write(corrupt_dir.join("project.json"), b"{ truncated")
            .expect("corrupt canonical fixture");
        fs::write(corrupt_dir.join("project.next.json"), b"{ also truncated")
            .expect("corrupt next fixture");

        let listed = store.list().expect("list healthy projects");

        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].id, healthy.id);
    }

    #[test]
    fn recovery_prefers_synced_next_even_when_wall_clock_moves_back() {
        let root = test_root();
        let store = ProjectStore::new(root.to_path_buf());
        let mut project = store
            .create(CreateProjectInput {
                name: "Project clock rollback".to_owned(),
                brief: "Bản next là write intent mới nhất".to_owned(),
            })
            .expect("create project");
        project.replace_script_with_plain("Nội dung mới");
        project.updated_at_ms = 0;
        project
            .stamp_current_input_hash()
            .expect("stamp next fixture hash");
        let bytes = serde_json::to_vec_pretty(&project).expect("serialize next fixture");
        write_synced(&root.join(&project.id).join("project.next.json"), &bytes)
            .expect("write synced next fixture");

        let listed = store.list().expect("recover newest write intent");

        assert_eq!(listed[0].script, "Nội dung mới");
    }

    fn v1_project_bytes(project_id: &str) -> Vec<u8> {
        serde_json::to_vec_pretty(&json!({
            "schemaVersion": 1,
            "id": project_id,
            "name": "Project v1",
            "brief": "Migration chỉ diễn ra trong bộ nhớ khi đọc",
            "script": "Nội dung cũ",
            "libraryFolder": null,
            "assets": [],
            "directorPlan": null,
            "createdAtMs": 10,
            "updatedAtMs": 20
        }))
        .expect("serialize v1 fixture")
    }

    #[test]
    fn load_and_list_migrate_v1_without_touching_source_bytes_or_mtime() {
        let root = test_root();
        let project_id = Uuid::new_v4().to_string();
        let project_dir = root.join(&project_id);
        fs::create_dir_all(&project_dir).expect("create v1 fixture dir");
        let path = project_dir.join("project.json");
        let original = v1_project_bytes(&project_id);
        fs::write(&path, &original).expect("write v1 fixture");
        let original_mtime = fs::metadata(&path)
            .and_then(|metadata| metadata.modified())
            .expect("v1 mtime");
        let store = ProjectStore::new(root.to_path_buf());

        let loaded = store.load(&project_id).expect("load migrated v1");
        let listed = store.list().expect("list migrated v1");

        assert_eq!(loaded.schema_version, crate::domain::PROJECT_SCHEMA_VERSION);
        assert_eq!(
            listed[0].schema_version,
            crate::domain::PROJECT_SCHEMA_VERSION
        );
        assert_eq!(fs::read(&path).expect("source bytes"), original);
        assert_eq!(
            fs::metadata(&path)
                .and_then(|metadata| metadata.modified())
                .expect("source mtime after reads"),
            original_mtime
        );
        assert!(!project_dir.join("project.v1.json").exists());
    }

    #[test]
    fn first_current_save_keeps_exact_one_time_v1_backup() {
        let root = test_root();
        let project_id = Uuid::new_v4().to_string();
        let project_dir = root.join(&project_id);
        fs::create_dir_all(&project_dir).expect("create v1 fixture dir");
        let original = v1_project_bytes(&project_id);
        fs::write(project_dir.join("project.json"), &original).expect("write v1 fixture");
        let store = ProjectStore::new(root.to_path_buf());
        let migrated = store.load(&project_id).expect("load migrated v1");

        let mut saved = store.save(migrated).expect("first v2 save");
        let backup_path = project_dir.join("project.v1.json");
        assert_eq!(fs::read(&backup_path).expect("v1 backup"), original);
        assert_eq!(
            migration::project_version(&fs::read(project_dir.join("project.json")).unwrap())
                .unwrap(),
            crate::domain::PROJECT_SCHEMA_VERSION
        );

        saved.replace_script_with_plain("Nội dung v2 mới hơn");
        store.save(saved).expect("second v2 save");
        assert_eq!(fs::read(backup_path).expect("stable v1 backup"), original);
    }
}

#[cfg(test)]
#[path = "store_revision_tests.rs"]
mod revision_tests;

#[cfg(test)]
#[path = "store_migration_backup_tests.rs"]
mod migration_backup_tests;
