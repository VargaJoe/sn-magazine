import { bindingQuery } from './context-binding';

const folder = { content: { Type: 'Folder' }, contextPath: '/Root/Content/Example' };
const widget = { ContentQuery: 'TypeIs:Article' };

test('child retrieval applies the widget filter once and retains the parent', () => {
  expect(bindingQuery({ ...folder, level: 'child' }, widget))
    .toBe("(TypeIs:Article +InFolder:'/Root/Content/Example') Path:'/Root/Content/Example'");
  expect(bindingQuery(folder)).not.toContain('undefined');
});

test('none retrieves only the bound context and deep preserves the configured query', () => {
  expect(bindingQuery({ ...folder, level: 'none' }, widget)).toBe("+Path:'/Root/Content/Example'");
  expect(bindingQuery({ level: 'deep' }, widget)).toBe(widget.ContentQuery);
});

test('a SmartFolder retains its own query', () => {
  expect(bindingQuery({ ...folder, content: { Type: 'SmartFolder' } }, widget)).toBeUndefined();
});
