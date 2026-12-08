export const referenceTypes = [
  { type: "agent", label: "Vai trò", hint: "gán cho nhân vật thực hiện" },
  { type: "skill", label: "Kỹ năng", hint: "Dùng kỹ năng này để làm điều đó" },
  { type: "issue", label: "Yêu cầu", hint: "Tìm yêu cầu và tiêu chí chấp nhận" },
  { type: "sop", label: "LOOP", hint: "Tham khảo quy trình làm việc" },
  { type: "run", label: "Lượt chạy", hint: "Kiểm tra tiến độ công việc" },
  { type: "repository", label: "Kho mã nguồn", hint: "Thêm bối cảnh kho lưu trữ" },
];
export function mentionAt(text, caret, references = []) {
  const before = text.slice(0, caret);
  const match = before.match(/@([^@\n]*)$/);
  if (!match || /[a-z0-9_.+-]/i.test(before[match.index - 1] || ""))
    return null;
  if (references.some((ref) => match[1].startsWith((ref.name || ref.id) + " ")))
    return null;
  return { start: match.index, end: caret, query: match[1] };
}
export function insertMention(text, range, reference) {
  const token = `@${reference.name || reference.id} `;
  return {
    text: text.slice(0, range.start) + token + text.slice(range.end),
    caret: range.start + token.length,
  };
}
