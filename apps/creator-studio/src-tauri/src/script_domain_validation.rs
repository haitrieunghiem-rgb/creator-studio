use super::{validate_required_text, validate_text};
use crate::domain::{ScriptDocument, ScriptSplitLayout, SCRIPT_DOCUMENT_VERSION};
use std::collections::HashSet;

pub(super) fn validate_script_document(document: &ScriptDocument) -> Result<(), String> {
    if document.version != SCRIPT_DOCUMENT_VERSION {
        return Err(format!(
            "ScriptDocument version {} chưa được hỗ trợ (cần {})",
            document.version, SCRIPT_DOCUMENT_VERSION
        ));
    }
    if document.scenes.len() > 120 {
        return Err("ScriptDocument vượt giới hạn 120 scene".to_owned());
    }
    let mut ids = HashSet::new();
    let mut plain_chars = 0usize;
    let mut html_chars = 0usize;
    for scene in &document.scenes {
        validate_required_text("script scene id", &scene.id, 200)?;
        if !ids.insert(scene.id.as_str()) {
            return Err(format!("ScriptDocument trùng scene id: {}", scene.id));
        }
        validate_text("script scene title", &scene.title, 512)?;
        validate_text("script scene narration", &scene.narration, 120_000)?;
        validate_text("script scene narrationHtml", &scene.narration_html, 240_000)?;
        validate_text("script scene visual", &scene.visual, 20_000)?;
        plain_chars += scene.narration.chars().count();
        html_chars += scene.narration_html.chars().count();
        if scene.keyword_marks.len() > 200 {
            return Err(format!("Scene {} vượt giới hạn 200 keyword", scene.id));
        }
        let mut anchors = HashSet::new();
        for mark in &scene.keyword_marks {
            validate_required_text("keyword anchorText", &mark.anchor_text, 500)?;
            validate_required_text("keyword displayText", &mark.display_text, 500)?;
            if !anchors.insert(mark.anchor_text.as_str()) {
                return Err(format!("Scene {} trùng keyword anchorText", scene.id));
            }
        }
        if scene.part_sources.len() > 100 {
            return Err(format!("Scene {} vượt giới hạn 100 source", scene.id));
        }
        let mut part_sources = HashSet::new();
        for source in &scene.part_sources {
            validate_required_text("part source", source, 512)?;
            if !part_sources.insert(source.as_str()) {
                return Err(format!("Scene {} chứa part source trùng", scene.id));
            }
        }
        if scene.segment_split_marks.len() > 200 {
            return Err(format!("Scene {} vượt giới hạn 200 source đoạn", scene.id));
        }
        let mut segment_anchors = HashSet::new();
        for mark in &scene.segment_split_marks {
            validate_required_text("segment source anchorText", &mark.anchor_text, 500)?;
            if !segment_anchors.insert(mark.anchor_text.as_str()) {
                return Err(format!(
                    "Scene {} trùng segment source anchorText",
                    scene.id
                ));
            }
            let expected_slots = match mark.layout {
                ScriptSplitLayout::Full => 1,
                ScriptSplitLayout::Diagonal
                | ScriptSplitLayout::Split2V
                | ScriptSplitLayout::Split2H => 2,
                ScriptSplitLayout::Split3 => 3,
                ScriptSplitLayout::Split4 => 4,
            };
            if mark.slots.len() != expected_slots {
                return Err(format!(
                    "Scene {} có số slot source không khớp layout",
                    scene.id
                ));
            }
            for slot in &mark.slots {
                validate_required_text("segment source tag", &slot.source_tag, 512)?;
                if slot
                    .in_sec
                    .is_some_and(|value| !value.is_finite() || value < 0.0)
                    || slot
                        .out_sec
                        .is_some_and(|value| !value.is_finite() || value < 0.0)
                    || matches!((slot.in_sec, slot.out_sec), (Some(start), Some(end)) if end <= start)
                {
                    return Err(format!("Scene {} có source range không hợp lệ", scene.id));
                }
            }
        }
        validate_text("script scene shortText", &scene.short_text, 20_000)?;
        validate_short_options(scene)?;
    }
    if plain_chars > 120_000 || html_chars > 240_000 {
        return Err("ScriptDocument vượt giới hạn nội dung".to_owned());
    }
    if let Some(short) = &document.short {
        validate_text("short opening", &short.opening, 5_000)?;
        validate_text("short afterIntro", &short.after_intro, 20_000)?;
        if short.source_asset_ids.len() > 100 {
            return Err("Short vượt giới hạn 100 source".to_owned());
        }
        let mut source_ids = HashSet::new();
        for source_id in &short.source_asset_ids {
            validate_required_text("short source asset id", source_id, 200)?;
            if !source_ids.insert(source_id.as_str()) {
                return Err("Short chứa source asset id trùng".to_owned());
            }
        }
        validate_short_document_options(short)?;
    }
    Ok(())
}

fn validate_short_document_options(
    short: &crate::domain::ScriptShortDocument,
) -> Result<(), String> {
    if short.options.len() > 5 {
        return Err("Short vượt giới hạn 5 phương án".to_owned());
    }
    if short.options.is_empty() {
        if short.selected_option_index.is_some() {
            return Err("Short chọn phương án không tồn tại".to_owned());
        }
        return Ok(());
    }
    for option in &short.options {
        validate_required_text("short option label", &option.label, 160)?;
        validate_required_text("short option style", &option.style, 160)?;
        validate_required_text("short option text", &option.text, 20_000)?;
        validate_text(
            "short option reason",
            option.reason.as_deref().unwrap_or_default(),
            2_000,
        )?;
        if option.score.is_some_and(|score| !score.is_finite()) {
            return Err("Short có option score không hợp lệ".to_owned());
        }
    }
    let selected = short
        .selected_option_index
        .ok_or_else(|| "Short chưa chọn phương án".to_owned())?;
    let option = short
        .options
        .get(selected)
        .ok_or_else(|| "Short chọn phương án ngoài phạm vi".to_owned())?;
    let selected_text = format!(
        "{}\n{}",
        short.opening.trim(),
        short.after_intro.trim()
    );
    if option.text.trim() != selected_text.trim() {
        return Err("Kịch bản Short lệch phương án đang chọn".to_owned());
    }
    Ok(())
}

fn validate_short_options(scene: &crate::domain::ScriptDocumentScene) -> Result<(), String> {
    if scene.short_options.len() > 5 {
        return Err(format!(
            "Scene {} vượt giới hạn 5 phương án short",
            scene.id
        ));
    }
    if scene.short_options.is_empty() {
        if scene.selected_short_option_index.is_some() {
            return Err(format!(
                "Scene {} chọn phương án short không tồn tại",
                scene.id
            ));
        }
        return Ok(());
    }
    for option in &scene.short_options {
        validate_required_text("short option label", &option.label, 160)?;
        validate_required_text("short option style", &option.style, 160)?;
        validate_required_text("short option text", &option.text, 20_000)?;
        validate_text(
            "short option reason",
            option.reason.as_deref().unwrap_or_default(),
            2_000,
        )?;
        if option.score.is_some_and(|score| !score.is_finite()) {
            return Err(format!(
                "Scene {} có short option score không hợp lệ",
                scene.id
            ));
        }
    }
    let selected = scene
        .selected_short_option_index
        .ok_or_else(|| format!("Scene {} chưa chọn phương án short", scene.id))?;
    let option = scene
        .short_options
        .get(selected)
        .ok_or_else(|| format!("Scene {} chọn phương án short ngoài phạm vi", scene.id))?;
    if option.text != scene.short_text {
        return Err(format!(
            "Scene {} có shortText lệch phương án đang chọn",
            scene.id
        ));
    }
    Ok(())
}
