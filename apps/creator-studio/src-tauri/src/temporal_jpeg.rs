use crate::temporal_error::TemporalEvidenceError;

const SOF_MARKERS: [u8; 13] = [
    0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
];

pub fn validate_temporal_jpeg(bytes: &[u8]) -> Result<(), TemporalEvidenceError> {
    let (width, height) = jpeg_dimensions(bytes).ok_or_else(|| {
        TemporalEvidenceError::Invalid("JPEG thiếu magic hoặc SOF hợp lệ".to_owned())
    })?;
    if (width, height) != (1280, 630) {
        return Err(TemporalEvidenceError::Invalid(format!(
            "kích thước temporal sheet phải là 1280x630, nhận {width}x{height}"
        )));
    }
    Ok(())
}

pub fn jpeg_dimensions(bytes: &[u8]) -> Option<(u16, u16)> {
    if bytes.len() < 4 || bytes[..2] != [0xff, 0xd8] {
        return None;
    }
    let mut cursor = 2;
    while cursor + 1 < bytes.len() {
        while cursor < bytes.len() && bytes[cursor] != 0xff {
            cursor += 1;
        }
        while cursor < bytes.len() && bytes[cursor] == 0xff {
            cursor += 1;
        }
        if cursor >= bytes.len() {
            return None;
        }
        let marker = bytes[cursor];
        cursor += 1;
        if marker == 0xd9 || marker == 0xda {
            return None;
        }
        if marker == 0x01 || (0xd0..=0xd8).contains(&marker) {
            continue;
        }
        if cursor + 2 > bytes.len() {
            return None;
        }
        let length = u16::from_be_bytes([bytes[cursor], bytes[cursor + 1]]) as usize;
        if length < 2 || cursor + length > bytes.len() {
            return None;
        }
        if SOF_MARKERS.contains(&marker) {
            if length < 7 {
                return None;
            }
            let height = u16::from_be_bytes([bytes[cursor + 3], bytes[cursor + 4]]);
            let width = u16::from_be_bytes([bytes[cursor + 5], bytes[cursor + 6]]);
            return (width > 0 && height > 0).then_some((width, height));
        }
        cursor += length;
    }
    None
}
