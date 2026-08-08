# Thông báo phần mềm bên thứ ba

Creator Studio chứa các phần đáng kể được sửa đổi từ OpenCut Classic, tại snapshot tham chiếu:

- Repository: https://github.com/OpenCut-app/opencut-classic
- Commit: `cf5e79e919144200294fb9fed22a222592a0aeea`
- License: MIT

## OpenCut

Copyright 2025-2026 OpenCut

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the “Software”), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## FFmpeg

Creator Studio đóng gói FFmpeg từ package `ffmpeg-static` 5.3.0 để xử lý media cục bộ. Binary này được phân phối theo GNU GPL v3 hoặc mới hơn. Bản đầy đủ của giấy phép được đặt cạnh executable dưới tên `FFMPEG_LICENSE.txt` khi build.

- Package: https://github.com/eugeneware/ffmpeg-static
- FFmpeg source: https://ffmpeg.org/download.html
- License: GPL-3.0-or-later

## MediaPipe Tasks Vision

Hiệu ứng tách phông nền đóng gói WebAssembly runtime và selfie segmentation model của MediaPipe để suy luận cục bộ.

- Repository: https://github.com/google-ai-edge/mediapipe
- Package: `@mediapipe/tasks-vision` 0.10.35
- License: Apache-2.0
- License text: [`third_party/mediapipe/LICENSE`](./third_party/mediapipe/LICENSE)

## Phông chữ

Creator Studio phân phối các subset WOFF2 của những phông chữ sau theo SIL Open Font License 1.1:

- Space Grotesk — https://github.com/floriankarsten/space-grotesk
- Hanken Grotesk — https://github.com/marcologous/hanken-grotesk
- JetBrains Mono — https://github.com/JetBrains/JetBrainsMono
- License text: [`third_party/fonts/OFL-1.1.txt`](./third_party/fonts/OFL-1.1.txt)
