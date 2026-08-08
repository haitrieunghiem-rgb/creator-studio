const DIGITS: [&str; 10] = [
    "không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín",
];
const MINIMAX_COMMA_PAUSE: &str = "<#0.01#>";
const MINIMAX_PERIOD_PAUSE: &str = "<#0.01#>";
const MINIMAX_COMMA_SENTINEL: &str = "\u{e000}";
const MINIMAX_PERIOD_SENTINEL: &str = "\u{e001}";

pub fn vietnamese_integer(value: u64) -> String {
    if value == 0 {
        return DIGITS[0].to_owned();
    }
    if value > 999_999 {
        return value
            .to_string()
            .bytes()
            .map(|digit| DIGITS[(digit - b'0') as usize])
            .collect::<Vec<_>>()
            .join(" ");
    }
    let thousands = value / 1_000;
    let rest = value % 1_000;
    let mut parts = Vec::new();
    if thousands > 0 {
        parts.push(read_under_1000(thousands, true));
        parts.push("nghìn".to_owned());
        if rest > 0 {
            parts.push(read_under_1000(rest, false));
        }
    } else {
        parts.push(read_under_1000(rest, true));
    }
    parts.join(" ")
}

pub fn normalize_narration_for_tts(input: &str) -> String {
    if input.is_empty() {
        return String::new();
    }
    let newline_normalized = normalize_newlines(input);
    let number_normalized = replace_standalone_numbers(&newline_normalized);
    let period_normalized = soften_periods(&number_normalized);
    let spaced = collapse_horizontal_runs(&period_normalized);
    let commas = collapse_duplicate_commas(&spaced);
    let punctuation = remove_space_before_punctuation(&commas);
    trim_trailing_commas(punctuation.trim())
}

pub fn normalize_narration_for_minimax(input: &str) -> String {
    if input.is_empty() {
        return String::new();
    }
    let protected = input
        .replace(MINIMAX_COMMA_PAUSE, MINIMAX_COMMA_SENTINEL)
        .replace(MINIMAX_PERIOD_PAUSE, MINIMAX_PERIOD_SENTINEL);
    let newline_normalized = normalize_newlines(&protected);
    let number_normalized = replace_standalone_numbers(&newline_normalized);
    let spaced = collapse_horizontal_runs(&number_normalized);
    let punctuation = remove_space_before_punctuation(&spaced);
    insert_minimax_pauses(punctuation.trim())
        .replace(MINIMAX_COMMA_SENTINEL, MINIMAX_COMMA_PAUSE)
        .replace(MINIMAX_PERIOD_SENTINEL, MINIMAX_PERIOD_PAUSE)
}

fn read_under_1000(value: u64, leading: bool) -> String {
    let hundreds = value / 100;
    let tens = (value % 100) / 10;
    let units = value % 10;
    let mut parts = Vec::new();
    if hundreds > 0 {
        parts.push(DIGITS[hundreds as usize]);
        parts.push("trăm");
    } else if !leading && (tens > 0 || units > 0) {
        parts.push("không");
        parts.push("trăm");
    }
    if tens > 1 {
        parts.push(DIGITS[tens as usize]);
        parts.push("mươi");
        match units {
            1 => parts.push("mốt"),
            5 => parts.push("lăm"),
            0 => {}
            _ => parts.push(DIGITS[units as usize]),
        }
    } else if tens == 1 {
        parts.push("mười");
        match units {
            5 => parts.push("lăm"),
            0 => {}
            _ => parts.push(DIGITS[units as usize]),
        }
    } else if units > 0 {
        if hundreds > 0 || !leading {
            parts.push("lẻ");
        }
        parts.push(DIGITS[units as usize]);
    }
    parts.join(" ")
}

fn normalize_newlines(input: &str) -> String {
    let mut output = String::with_capacity(input.len());
    let mut chars = input.chars().peekable();
    while let Some(character) = chars.next() {
        if character == '\r' && chars.peek() == Some(&'\n') {
            chars.next();
            output.push(' ');
        } else if character == '\n' {
            output.push(' ');
        } else {
            output.push(character);
        }
    }
    output
}

fn replace_standalone_numbers(input: &str) -> String {
    let characters: Vec<char> = input.chars().collect();
    let mut output = String::with_capacity(input.len());
    let mut index = 0;
    while index < characters.len() {
        if !characters[index].is_ascii_digit() {
            output.push(characters[index]);
            index += 1;
            continue;
        }
        let start = index;
        while index < characters.len() && characters[index].is_ascii_digit() {
            index += 1;
        }
        let bounded_by_identifier = start
            .checked_sub(1)
            .and_then(|position| characters.get(position))
            .is_some_and(|character| character.is_alphabetic() || character.is_ascii_digit())
            || characters
                .get(index)
                .is_some_and(|character| character.is_alphabetic() || character.is_ascii_digit());
        let digits: String = characters[start..index].iter().collect();
        if bounded_by_identifier {
            output.push_str(&digits);
        } else {
            output.push_str(&read_digit_run(&digits));
        }
    }
    output
}

fn read_digit_run(digits: &str) -> String {
    let canonical = digits.trim_start_matches('0');
    if canonical.is_empty() {
        return DIGITS[0].to_owned();
    }
    match canonical.parse::<u64>() {
        Ok(value) if value <= 999_999 => vietnamese_integer(value),
        _ => canonical
            .bytes()
            .map(|digit| DIGITS[(digit - b'0') as usize])
            .collect::<Vec<_>>()
            .join(" "),
    }
}

fn soften_periods(input: &str) -> String {
    let mut output = String::with_capacity(input.len());
    let mut chars = input.chars().peekable();
    while let Some(character) = chars.next() {
        if character != '.' {
            output.push(character);
            continue;
        }
        while output.ends_with(char::is_whitespace) {
            output.pop();
        }
        output.push_str(", ");
        while chars.peek().is_some_and(|next| next.is_whitespace()) {
            chars.next();
        }
    }
    output
}

fn collapse_horizontal_runs(input: &str) -> String {
    let mut output = String::with_capacity(input.len());
    let mut chars = input.chars().peekable();
    while let Some(character) = chars.next() {
        if character != ' ' && character != '\t' {
            output.push(character);
            continue;
        }
        let mut count = 1;
        while chars
            .peek()
            .is_some_and(|next| *next == ' ' || *next == '\t')
        {
            chars.next();
            count += 1;
        }
        if count == 1 {
            output.push(character);
        } else {
            output.push(' ');
        }
    }
    output
}

fn collapse_duplicate_commas(input: &str) -> String {
    let mut output = String::with_capacity(input.len());
    let mut chars = input.chars().peekable();
    while let Some(character) = chars.next() {
        output.push(character);
        if character != ',' {
            continue;
        }
        loop {
            let mut probe = chars.clone();
            while probe.peek().is_some_and(|next| next.is_whitespace()) {
                probe.next();
            }
            if probe.peek() != Some(&',') {
                break;
            }
            chars = probe;
            chars.next();
        }
    }
    output
}

fn remove_space_before_punctuation(input: &str) -> String {
    let mut output = String::with_capacity(input.len());
    for character in input.chars() {
        if matches!(character, ',' | '!' | '?' | ';' | ':') {
            while output.ends_with(char::is_whitespace) {
                output.pop();
            }
        }
        output.push(character);
    }
    output
}

fn insert_minimax_pauses(input: &str) -> String {
    let characters: Vec<char> = input.chars().collect();
    let mut output = String::with_capacity(input.len() + 16);
    let mut has_spoken_before = false;

    for (index, character) in characters.iter().copied().enumerate() {
        output.push(character);
        if !matches!(character, ',' | '.') {
            has_spoken_before |= character.is_alphanumeric();
            continue;
        }

        let mut next = index + 1;
        while characters
            .get(next)
            .is_some_and(|value| value.is_whitespace())
        {
            next += 1;
        }
        if characters
            .get(next)
            .is_some_and(|value| matches!(value, ',' | '.'))
        {
            continue;
        }
        if characters
            .get(next)
            .is_some_and(|value| matches!(*value, '\u{e000}' | '\u{e001}'))
        {
            continue;
        }

        let has_spoken_after = characters[next..]
            .iter()
            .any(|value| value.is_alphanumeric());
        if has_spoken_before && has_spoken_after {
            output.push_str(if character == '.' {
                MINIMAX_PERIOD_PAUSE
            } else {
                MINIMAX_COMMA_PAUSE
            });
        }
    }

    output
}

fn trim_trailing_commas(input: &str) -> String {
    let mut output = input.to_owned();
    while output.ends_with(',') {
        output.pop();
        output = output.trim_end().to_owned();
    }
    output
}
