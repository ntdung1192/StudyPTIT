import { fail, requiredString } from './http.js';

export const MAX_GOAL_ITEMS = 50;

const invalid = (field, message) =>
  fail(400, 'VALIDATION_ERROR', 'Dữ liệu gửi lên không hợp lệ.', [{ field, message }]);

// Kiểm tra danh sách việc cần làm của mục tiêu và trả về mảng sạch [{ title, done }].
export function goalItems(value) {
  if (!Array.isArray(value) || value.length > MAX_GOAL_ITEMS)
    invalid('items', `Danh sách việc phải là mảng, tối đa ${MAX_GOAL_ITEMS} việc.`);
  return value.map((item, index) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item))
      invalid(`items.${index}`, 'Mỗi việc phải có dạng { title, done }.');
    if (item.done !== undefined && typeof item.done !== 'boolean')
      invalid(`items.${index}.done`, 'Trạng thái done phải là true hoặc false.');
    return { title: requiredString(item.title, `items.${index}.title`), done: item.done === true };
  });
}
