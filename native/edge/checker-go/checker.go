// Item 99, the Go implementation of atlas:doc/checker: item 99 asks for one in Go. The
// rules are those of kernels/edge/src/lint.almd. scripts/build.d/edge.sh generates the
// bindings around this file with componentize-go.
package export_atlas_doc_checker

import (
	"fmt"
	"strings"
	"unicode/utf8"

	"wit_component/atlas_doc_checker"
)

func fullWidth(r rune) bool {
	return r >= '０' && r <= '９' || r >= 'Ａ' && r <= 'Ｚ' || r >= 'ａ' && r <= 'ｚ'
}

func Check(text string) []atlas_doc_checker.Finding {
	found := []atlas_doc_checker.Finding{}
	for i, line := range strings.Split(text, "\n") {
		add := func(message string) {
			found = append(found, atlas_doc_checker.Finding{Line: uint32(i + 1), Message: message})
		}
		if strings.TrimRight(line, " \t\r　") != line {
			add("行末に空白があります")
		}
		if strings.Contains(line, "\t") {
			add("タブが使われています")
		}
		if strings.Contains(line, "TODO") {
			add("TODO が残っています")
		}
		if at := strings.IndexFunc(line, fullWidth); at >= 0 {
			r, _ := utf8.DecodeRuneInString(line[at:])
			add(fmt.Sprintf("全角の英数字「%c」があります", r))
		}
		if strings.Contains(strings.ReplaceAll(line, "サーバー", ""), "サーバ") {
			add("「サーバ」は「サーバー」と書きます")
		}
		if n := utf8.RuneCountInString(line); n > 60 {
			add(fmt.Sprintf("1 行が 60 文字を超えています（%d 文字）", n))
		}
	}
	return found
}
