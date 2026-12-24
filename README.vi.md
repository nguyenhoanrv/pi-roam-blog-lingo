# Thư viện blog

Dán link một bài blog kỹ thuật, nhận lại trọn bài bằng ngôn ngữ của bạn, rồi hỏi AI về bất kỳ dòng nào trong lúc đọc. Đây là
plugin cho [Pi Roam](https://github.com/earendil-works/pi).

[English](README.md)

https://github.com/user-attachments/assets/0e40c086-f13b-4380-bd17-fa4757a1bf30

Video giới thiệu 38 giây, dùng bài viết mẫu. Nhạc: Sascha Ende, [ende.app](https://ende.app)
([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), có chỉnh sửa.

![Một bài đã dịch trong trình đọc, bên cạnh là khung trò chuyện giải thích đoạn vừa chọn](docs/images/reader-chat.vi.png)

- **Dịch:** agent của Pi dịch từng đoạn, giữ nguyên ảnh và code, giải thích chỗ khó ngay tại chỗ. Bạn chọn ngôn ngữ, chủ đề và
  model.
- **Lưu:** các bài xếp theo chủ đề hoặc theo ngày dịch, có ảnh bìa, tóm tắt, thẻ, và ô tìm kiếm không cần gõ dấu.
- **Hỏi:** chọn một đoạn rồi bấm **Giải thích** hoặc **Hỏi AI**. Khung trò chuyện mở ngay cạnh bài và nhớ những gì đã hỏi.

Đây là plugin của cộng đồng, không phải do Earendil (đơn vị làm ra Pi Roam) phát hành hay bảo trợ.

## Cài đặt

Bạn cần Pi Roam từ 1.10.0 trở lên trong dòng phiên bản 1 (đã thử với 1.10.0 và 1.11.0) và một model mà Pi của bạn dùng được.

Với tài khoản chủ của Pi, mở **Settings → Plugins → Add plugin** rồi dán:

```text
git:github.com/nguyenhoanrv/pi-roam-blog-lingo
```

Hoặc, nếu máy có lệnh `pi-roam` và Pi đang chạy:

```sh
pi-roam plugin install git:github.com/nguyenhoanrv/pi-roam-blog-lingo
```

Pi cho xem những gì tìm thấy và hỏi lại trước khi cài. Code phía server của plugin chạy trên máy cài Pi và đọc được mọi dữ liệu
của Pi đó, nên chỉ cài thứ bạn tin. Mọi file ở đây đều là mã nguồn đọc được, không có gì đóng gói sẵn.

**Trước khi cập nhật:** hãy sao lưu Pi. Phiên bản mới có thể đổi cách lưu bài, và sau đó phiên bản cũ không mở lại được thư viện.

## Bắt đầu

1. Mở **Thư viện blog** từ thanh bên của Coding, bằng ⌘K, hoặc từ Home.
2. Bấm **Dịch bài mới**, dán link, chọn ngôn ngữ và model. Pi mở một phiên mới dưới tên bạn.
3. Khi dịch xong, bấm **Mở bài** trên thẻ trong phiên đó.
4. Chọn một đoạn bạn chưa hiểu rồi bấm **Giải thích**.

Bạn đã có sẵn bài dịch dạng Markdown? **⋯ → Nhập từ thư mục** cho xem trước những gì tìm thấy rồi mới nhập.

**⋯ → Cài đặt thư viện** có phần ghi chú cho agent: giọng văn bạn thích, cách xưng hô với người đọc, thuật ngữ cần giữ nguyên.
Agent đọc phần này trước mỗi lần dịch.

Xem thêm [hướng dẫn kèm ảnh](docs/guide.md) (tiếng Anh).

## Ngôn ngữ

- **Bài viết:** ngôn ngữ nào cũng được, kể cả viết từ phải sang trái. Mỗi bài gốc lưu được một bản cho mỗi ngôn ngữ. Bản dịch hay
  đến đâu tùy vào model bạn chọn.
- **Giao diện của plugin:** tiếng Anh và tiếng Việt, mỗi người tự chọn.
- **Tìm kiếm:** không cần gõ dấu. Tìm được chữ Trung, Nhật, Thái viết liền. Chưa hiểu biến thể của từ và từ đồng nghĩa.

## Plugin chạm tới những gì

- **Mạng:** bản thân plugin không gửi yêu cầu nào ra ngoài. Agent của Pi tải bài bằng những công cụ bạn đã cấp. Nội dung bài và
  câu hỏi của bạn được gửi tới model bạn chọn.
- **File:** chỉ thư mục bạn nhập vào hoặc xuất ra, và những file agent nêu tên khi lưu bài. File nhập vào không bao giờ bị sửa, và
  khi xuất không ghi đè lên thư mục đã có.
- **Dữ liệu của bạn:** bài và ảnh nằm trong kho dữ liệu của chính Pi và trong các bản sao lưu của Pi.

Ai được đọc, lưu, nhập và xóa là theo vai trò trong Pi: xem [quyền và dữ liệu](docs/access.md) (tiếng Anh).

## Bài viết của người khác

Dịch bài của ai đó không biến bài thành của bạn. Bản quyền, và việc bạn làm gì với bản dịch, là trách nhiệm của bạn. Hãy dùng để tự
đọc, giữ link tới bài gốc (trình đọc hiện link này ở mọi bài có link), và hỏi tác giả trước khi đăng lại bất cứ thứ gì.

## Dành cho agent

Agent trong các phiên của bạn cũng dùng được thư viện: liệt kê, tìm, đọc, lưu, gắn thẻ, xếp chủ đề, và đọc quy tắc để dịch cho tốt.
Hãy thử hỏi: “các bài của tôi nói gì về hàng đợi?”. Danh sách công cụ ở [đây](docs/agents.md) (tiếng Anh). Tên của chúng bắt đầu bằng
`hoan__blogs__library__` vì tên riêng của plugin là `hoan.blogs`: Pi lưu dữ liệu của bạn dưới tên đó, nên tên này giữ nguyên dù kho
mã có tên gì.

## Phát triển

[Cách chạy kiểm tra và test](docs/develop.md) (tiếng Anh) · [Các thay đổi](CHANGELOG.md) (tiếng Anh) · [Giấy phép MIT](LICENSE)
