use std::fs;
use std::ops::Deref;
use std::path::{Path, PathBuf};
use uuid::Uuid;

pub(crate) struct TestDir {
    path: PathBuf,
}

impl TestDir {
    pub(crate) fn new(prefix: &str) -> Self {
        let path = std::env::temp_dir().join(format!("{prefix}-{}", Uuid::new_v4()));
        fs::create_dir_all(&path).expect("create test fixture directory");
        let path = path
            .canonicalize()
            .expect("canonical test fixture directory");
        Self { path }
    }
}

impl Deref for TestDir {
    type Target = Path;

    fn deref(&self) -> &Self::Target {
        &self.path
    }
}

impl Drop for TestDir {
    fn drop(&mut self) {
        if let Err(error) = fs::remove_dir_all(&self.path) {
            if error.kind() != std::io::ErrorKind::NotFound {
                eprintln!(
                    "[CreatorStudio test] không dọn được fixture {}: {error}",
                    self.path.display()
                );
            }
        }
    }
}
