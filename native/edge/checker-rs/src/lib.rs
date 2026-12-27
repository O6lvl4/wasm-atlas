// Item 99, the Rust implementation of atlas:doc/checker: item 99 asks for one in Rust. The
// rules are those of kernels/edge/src/lint.almd.
wit_bindgen::generate!({ path: "../wit", world: "checker-plugin" });

use exports::atlas::doc::checker::{Finding, Guest};

struct Checker;

fn full_width(c: &char) -> bool {
    matches!(c, '０'..='９' | 'Ａ'..='Ｚ' | 'ａ'..='ｚ')
}

fn findings(text: &str) -> Vec<Finding> {
    let mut found = Vec::new();
    for (i, line) in text.split('\n').enumerate() {
        let mut add = |message: String| found.push(Finding { line: i as u32 + 1, message });
        if line.trim_end_matches([' ', '\t', '\r', '\u{3000}']) != line {
            add("行末に空白があります".into());
        }
        if line.contains('\t') {
            add("タブが使われています".into());
        }
        if line.contains("TODO") {
            add("TODO が残っています".into());
        }
        if let Some(c) = line.chars().find(full_width) {
            add(format!("全角の英数字「{c}」があります"));
        }
        if line.replace("サーバー", "").contains("サーバ") {
            add("「サーバ」は「サーバー」と書きます".into());
        }
        let n = line.chars().count();
        if n > 60 {
            add(format!("1 行が 60 文字を超えています（{n} 文字）"));
        }
    }
    found
}

impl Guest for Checker {
    fn check(text: String) -> Vec<Finding> {
        findings(&text)
    }
}

export!(Checker);
