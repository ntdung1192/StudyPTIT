// Gọi Express app qua một cổng tạm trên 127.0.0.1, để request đi qua đúng đường HTTP thật (kể cả đọc body JSON).
export async function invokeApp(app, { method = 'GET', url = '/', headers = {}, body = null }) {
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  try {
    const { port } = server.address();
    const response = await fetch(`http://127.0.0.1:${port}${url}`, {
      method,
      headers,
      ...(body === null ? {} : { body }),
    });
    const text = await response.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return { status: response.status, headers: Object.fromEntries(response.headers), text, json };
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}
