// Đa ngôn ngữ: câu tiếng Anh viết thẳng trong code và cũng là khóa tra từ điển,
// nên thêm một ngôn ngữ mới chỉ cần thêm một từ điển { 'câu tiếng Anh': 'bản dịch' }.

// Câu chưa có bản dịch thì hiện nguyên tiếng Anh; {name} trong câu được thay bằng params.name
export function translate(dictionary, text, params) {
  const translated = (dictionary && dictionary[text]) || text;
  if (!params) return translated;
  return translated.replace(/\{(\w+)\}/g, (placeholder, key) => (key in params ? String(params[key]) : placeholder));
}
