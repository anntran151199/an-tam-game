# an tâm · game đoán tên bài

Game đoán tên bài cho buổi nghe anbum đầu tay "an tâm".

- `host.html`: màn hình của An (chiếu lên máy chiếu, cần mật khẩu).
- `index.html`: trang khách mở khi quét mã QR.
- `data.js`: tên bài và lời đã mã hoá, chỉ mở được bằng mật khẩu.

Đồng bộ qua MQTT công cộng, mọi tin nhắn được mã hoá bằng khoá nằm trong mã QR.
