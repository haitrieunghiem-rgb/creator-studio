use crate::temporal_evidence::TemporalCandidateEvidence;
use crate::temporal_refinement_output::{validate_refinement_candidate, TemporalRangeRefinement};

#[test]
fn rejects_range_inside_video_but_outside_seen_candidate() {
    let candidate = TemporalCandidateEvidence {
        id: "c01".to_owned(),
        start_sec: 20.0,
        end_sec: 30.0,
    };
    let inside = TemporalRangeRefinement {
        scene_id: "scene-1".to_owned(),
        asset_id: "asset-1".to_owned(),
        candidate_id: "c01".to_owned(),
        source_start_sec: 21.0,
        source_end_sec: 29.0,
    };
    let outside = TemporalRangeRefinement {
        source_start_sec: 10.0,
        source_end_sec: 18.0,
        ..inside.clone()
    };

    validate_refinement_candidate(&inside, &candidate).expect("inside candidate");
    assert!(validate_refinement_candidate(&outside, &candidate)
        .expect_err("unseen range must fail")
        .contains("candidate"));
}
