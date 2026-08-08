# Creator Studio

Creator Studio là ứng dụng dựng nội dung mã nguồn mở, chạy độc lập bằng Tauri, Rust và React. Repo này có lịch sử Git riêng, dữ liệu riêng và không cần một ứng dụng chủ, plugin host hay dịch vụ cập nhật riêng để hoạt động.

Ứng dụng gồm ba workspace:

- **Kịch bản** để soạn, tổ chức và chuẩn bị nội dung.
- **Thư viện** để duyệt, xem trước, cắt, ghép và quản lý media cục bộ.
- **Studio** để dựng timeline, chỉnh sửa và export video.

AI Director là công cụ hỗ trợ xuyên suốt các workspace. Các tính năng AI là tùy chọn; editor và thư viện vẫn dùng được khi không cấu hình provider.

## Trạng thái

Đây là bản khởi đầu `0.1.0`, ưu tiên Windows. Editor có nguồn gốc từ các phần đã sửa đổi của OpenCut Classic; thông tin commit và giấy phép nằm trong [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).

Repo không chứa updater, cơ chế liên kết với app khác, profile riêng tư, credential hay dữ liệu người dùng. Project runtime được lưu tại thư mục dữ liệu của Creator Studio trên máy người dùng.

Các asset MediaPipe dùng cho tách phông nền được bundle để chạy cục bộ; license nằm trong `third_party/mediapipe`.

## Yêu cầu

- Node.js 24
- pnpm 10.33.2
- Rust stable
- Microsoft WebView2 Runtime trên Windows

## Chạy từ source

```powershell
pnpm install --frozen-lockfile
pnpm dev:app
```

Chạy riêng frontend trong trình duyệt:

```powershell
pnpm dev
```

## Kiểm chứng

```powershell
pnpm typecheck
pnpm build
pnpm test:native
```

Tạo installer Windows:

```powershell
pnpm build:app
```

Lệnh native tự chuẩn bị FFmpeg sidecar từ package `ffmpeg-static`. Không commit binary được sinh ra vào repo.

## AI và TTS tùy chọn

- AI Director có thể gọi Codex CLI đã được cài và đăng nhập trên máy.
- TTS dùng MiniMax khi người dùng cung cấp API key; key được lưu trong credential store của hệ điều hành, không nằm trong source hoặc project file.
- Không có test mặc định nào gọi provider trả phí.

## Kiến trúc

```text
React shell
  -> Tauri commands
    -> project, library, media and AI services in Rust
      -> editable Studio timeline
        -> local export
```

Frontend dùng các package workspace `@creator-studio/core` và `@creator-studio/ui`. Native backend thuộc riêng app Tauri tại `apps/creator-studio/src-tauri`.

## Đóng góp và bảo mật

Xem [CONTRIBUTING.md](./CONTRIBUTING.md) trước khi gửi pull request. Báo cáo lỗ hổng theo [SECURITY.md](./SECURITY.md), không đăng credential hoặc dữ liệu riêng tư vào issue công khai.

## Giấy phép

Source của Creator Studio được phát hành theo giấy phép [MIT](./LICENSE). Thành phần và binary bên thứ ba có giấy phép riêng được liệt kê trong [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
