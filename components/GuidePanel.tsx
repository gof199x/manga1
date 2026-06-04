
import React from 'react';

export const GuidePanel: React.FC = () => {
  return (
    <div className="p-6 max-w-5xl mx-auto min-h-screen">
      <h1 className="text-3xl font-bold text-slate-800 mb-8 flex items-center gap-3 uppercase border-b pb-4 border-slate-200">
        <span className="text-4xl">📚</span> Hướng Dẫn Sử Dụng
      </h1>

      <div className="space-y-10">
        
        {/* 1. GIỚI THIỆU */}
        <section>
          <h2 className="text-xl font-bold text-indigo-700 mb-4 flex items-center gap-2">
            1. Giới thiệu chung
          </h2>
          <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 text-slate-700 leading-relaxed">
            <p className="mb-2">
              <strong>MangaTranslator AI</strong> là bộ công cụ hỗ trợ dịch truyện tranh tự động sử dụng công nghệ AI tiên tiến (Gemini 2.5 & 3.0).
              Ứng dụng giúp các nhóm dịch (Trans/Edit) tăng tốc độ làm việc thông qua 3 tính năng chính:
            </p>
            <ul className="list-disc list-inside space-y-1 ml-4">
              <li><strong>Trang Chủ:</strong> Dịch và trau chuốt kịch bản text, quản lý xưng hô nhân vật chặt chẽ.</li>
              <li><strong>Dịch Trang Truyện:</strong> Quét chữ (OCR) trực tiếp từ ảnh và dịch sang tiếng Việt.</li>
              <li><strong>Phân Tích Truyện:</strong> Đọc hiểu nội dung, tóm tắt và phân tích bối cảnh để hỗ trợ dịch đúng ngữ cảnh.</li>
            </ul>
          </div>
        </section>

        {/* 2. HƯỚNG DẪN SCRIPT EDITOR */}
        <section>
          <h2 className="text-xl font-bold text-indigo-700 mb-4 flex items-center gap-2">
            2. Hướng dẫn Dịch văn bản truyện (Trang chủ)
          </h2>
          <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 text-slate-700 space-y-4">
             <div className="flex gap-4 items-start">
                <span className="bg-indigo-100 text-indigo-700 font-bold px-3 py-1 rounded text-sm shrink-0">Bước 1</span>
                <div>
                   <h4 className="font-bold text-slate-800">Nhập dữ liệu</h4>
                   <p className="text-sm mt-1">
                      Bạn có thể tải lên file text (.txt) chứa lời thoại hoặc nhập thủ công vào bảng. 
                      Mỗi dòng text nên là một câu thoại hoặc một ô thoại.
                   </p>
                </div>
             </div>
             
             <div className="flex gap-4 items-start">
                <span className="bg-indigo-100 text-indigo-700 font-bold px-3 py-1 rounded text-sm shrink-0">Bước 2</span>
                <div>
                   <h4 className="font-bold text-slate-800">Cấu hình Nhân vật & Xưng hô (Quan trọng)</h4>
                   <p className="text-sm mt-1">
                      Mở thanh bên trái (Cài đặt) để thêm tên các nhân vật. Sau đó, thiết lập <strong>Xưng hô giữa các nhân vật</strong> (Ví dụ: A gọi B là "anh", xưng "em"). 
                      AI sẽ tuân thủ tuyệt đối quy tắc này để tránh lỗi xưng hô lộn xộn.
                   </p>
                </div>
             </div>

             <div className="flex gap-4 items-start">
                <span className="bg-indigo-100 text-indigo-700 font-bold px-3 py-1 rounded text-sm shrink-0">Bước 3</span>
                <div>
                   <h4 className="font-bold text-slate-800">Gán thông tin cho từng dòng thoại</h4>
                   <p className="text-sm mt-1">
                      Trong bảng chính, hãy chọn <strong>Nhân vật</strong> đang nói và <strong>Người nghe</strong> cho từng dòng. 
                      AI cần biết ai đang nói chuyện với ai để chọn từ ngữ phù hợp.
                   </p>
                </div>
             </div>

             <div className="flex gap-4 items-start">
                <span className="bg-indigo-100 text-indigo-700 font-bold px-3 py-1 rounded text-sm shrink-0">Bước 4</span>
                <div>
                   <h4 className="font-bold text-slate-800">Dịch & Trau chuốt</h4>
                   <p className="text-sm mt-1">
                      Nhấn nút <strong>"Dịch Ngay"</strong>. Quá trình gồm 2 giai đoạn: Dịch thô & Trau chuốt (Polishing). 
                      Kết quả cuối cùng sẽ nằm ở cột "Văn bản thuần".
                   </p>
                </div>
             </div>
          </div>
        </section>

        {/* 3. HƯỚNG DẪN DỊCH ẢNH */}
        <section>
          <h2 className="text-xl font-bold text-indigo-700 mb-4 flex items-center gap-2">
            3. Hướng dẫn Dịch Trang Truyện
          </h2>
          <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 text-slate-700 space-y-4">
            <ul className="list-disc list-inside space-y-2">
                <li><strong>Tải ảnh:</strong> Chọn các trang truyện (JPG/PNG/WebP). Nên tải theo thứ tự trang.</li>
                <li><strong>Chọn loại truyện:</strong> Manga (Nhật - đọc phải sang trái), Manhwa/Manhua (Hàn/Trung - đọc trái sang phải). Điều này giúp AI quét thứ tự bóng thoại đúng.</li>
                <li><strong>Quy trình:</strong> 
                    <br/> - Nhấn <strong>Quét OCR</strong> để lấy chữ từ ảnh.
                    <br/> - Kiểm tra và sửa lại text OCR nếu cần.
                    <br/> - Nhấn <strong>Dịch</strong> để chuyển ngữ sang tiếng Việt.
                </li>
                <li><strong>Mẹo:</strong> Di chuột vào ảnh để phóng to (Zoom) soi các chữ nhỏ/mờ.</li>
            </ul>
          </div>
        </section>

        {/* 4. LƯU Ý */}
        <section>
          <h2 className="text-xl font-bold text-red-600 mb-4 flex items-center gap-2">
            4. Các lỗi thường gặp & Lưu ý
          </h2>
          <div className="bg-red-50 p-6 rounded-xl border border-red-100 text-slate-700 space-y-3">
             <p><strong>⚠ Lỗi 429 (Too Many Requests):</strong> Hệ thống đang quá tải do gửi quá nhiều yêu cầu liên tục. Hãy đợi khoảng 1 phút rồi thử lại.</p>
             <p><strong>⚠ Lỗi Safety Filter:</strong> Nếu truyện có nội dung bạo lực hoặc nhạy cảm, Google AI có thể từ chối dịch. Hãy thử tách nhỏ đoạn văn bản hoặc che bớt phần nhạy cảm trên ảnh.</p>
             <p><strong>⚠ Xưng hô sai:</strong> Kiểm tra kỹ phần cài đặt "Xưng hô giữa các nhân vật". Nếu chưa thiết lập, AI sẽ tự đoán và có thể đoán sai.</p>
             <p><strong>⚠ Dịch ảnh bị sót chữ:</strong> Ảnh quá mờ hoặc font chữ quá cách điệu (thư pháp) sẽ khó OCR. Hãy nhập tay bổ sung vào ô OCR.</p>
          </div>
        </section>

      </div>
    </div>
  );
};
