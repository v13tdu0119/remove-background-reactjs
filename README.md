# Remove Background — Browser Pipeline

Tách nền ảnh 100% trên trình duyệt.

## Tính năng

- **AI + Matting**: MODNet (ONNX/WebGPU) → bút chỉnh mask → KNN + Closed-Form Alpha Matting
- **Thủ công**: flood-fill màu nền + brush tẩy/khôi phục
- **Ctrl+V** dán ảnh từ clipboard

## Dev

```bash
npm install
npm run download-model   # tải Xenova/modnet fp16
npm run dev
```

## Build

```bash
npm run build
```

Model tự tải khi build (Hugging Face).

## Deploy

Đã cấu hình Vercel (`vercel.json`). Push repo lên GitHub rồi import vào Vercel, hoặc:

```bash
npx vercel --prod
```
