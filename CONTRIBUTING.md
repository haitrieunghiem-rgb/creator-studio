# Đóng góp cho Creator Studio

Cảm ơn bạn đã đóng góp. Hãy giữ pull request nhỏ, có mục tiêu rõ và không đưa dữ liệu hoặc cấu hình riêng tư vào repo.

## Thiết lập

```powershell
pnpm install --frozen-lockfile
pnpm typecheck
pnpm build
pnpm test:native
```

## Nguyên tắc

- Giữ Creator Studio là ứng dụng độc lập; không thêm phụ thuộc bắt buộc vào app host, plugin host hoặc dịch vụ cập nhật riêng.
- Tách renderer, transport Tauri và logic native theo ranh giới hiện có.
- Không commit API key, token, media cá nhân, build output hoặc FFmpeg binary được sinh ra.
- Thay đổi hành vi phải có test ở boundary gần nhất; UI thay đổi cần mô tả cách kiểm tra runtime trong pull request.
- Giữ attribution và giấy phép của thành phần upstream trong `THIRD_PARTY_NOTICES.md`.

## Pull request

Mô tả vấn đề, root cause hoặc mục tiêu sản phẩm, thay đổi đã làm và các gate đã chạy. Nếu chưa kiểm tra runtime, hãy ghi rõ giới hạn đó.
