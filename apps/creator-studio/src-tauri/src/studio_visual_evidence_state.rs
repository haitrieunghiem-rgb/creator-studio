use super::support::invalid_state;
use super::{SessionState, VisualEvidenceBinding, VisualEvidenceError, VisualEvidenceStore};

impl VisualEvidenceStore {
    pub fn active_binding(
        &self,
        evidence_id: &str,
    ) -> Result<VisualEvidenceBinding, VisualEvidenceError> {
        let state = self.lock_state()?;
        match &*state {
            SessionState::Active(active) if active.evidence_id == evidence_id => {
                Ok(active.binding.clone())
            }
            SessionState::Active(_) => Err(invalid_state("evidence id không khớp session active")),
            _ => Err(invalid_state("không có session active")),
        }
    }

    pub fn abort_active(&self, evidence_id: &str) -> Result<(), VisualEvidenceError> {
        let mut state = self.lock_state()?;
        match &*state {
            SessionState::Active(active) if active.evidence_id == evidence_id => {
                *state = SessionState::Empty;
                Ok(())
            }
            SessionState::Active(_) => Err(invalid_state(
                "evidence id không khớp session active cần abort",
            )),
            _ => Err(invalid_state("không có session active để abort")),
        }
    }

    pub fn finish_consumed(&self, evidence_id: &str) -> Result<(), VisualEvidenceError> {
        let mut state = self.lock_state()?;
        match &*state {
            SessionState::Consumed {
                evidence_id: current,
            } if current == evidence_id => {
                *state = SessionState::Empty;
                Ok(())
            }
            SessionState::Consumed { .. } => {
                Err(invalid_state("evidence id không khớp session consumed"))
            }
            _ => Err(invalid_state("không có session consumed để release")),
        }
    }
}
