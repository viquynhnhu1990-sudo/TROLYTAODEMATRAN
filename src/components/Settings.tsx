import React, { useState, useEffect } from 'react';
import { Save, Copy, Check, ExternalLink } from 'lucide-react';

const APPS_SCRIPT_CODE = `function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheets()[0]; 
    
    // Tự động tạo tiêu đề cột chuyên nghiệp nếu trang tính trống
    if (sheet.getLastRow() == 0) {
      sheet.appendRow([
        "THỜI GIAN", 
        "LỚP", 
        "KỲ THI", 
        "BỘ SÁCH", 
        "TIÊU ĐỀ ĐỀ THI", 
        "MA TRẬN",
        "SỐ CÂU",
        "ĐÁP ÁN TÓM TẮT",
        "NỘI DUNG ĐỀ THI",
        "DỮ LIỆU CHI TIẾT (JSON)"
      ]);
      sheet.getRange(1, 1, 1, 10).setFontWeight("bold").setBackground("#4a86e8").setFontColor("white");
    }
    
    // Trích xuất đáp án tóm tắt
    var summaryAnswers = "";
    var readableExam = "";
    if (data.data && data.data.sections) {
      var answers = [];
      data.data.sections.forEach(function(section) {
        readableExam += "--- " + section.title.toUpperCase() + " ---\\n";
        section.questions.forEach(function(q) {
          readableExam += "Câu " + q.id + " (" + q.points + "đ): " + q.content + "\\n";
          if (q.options && q.options.length > 0) {
            q.options.forEach(function(opt) { readableExam += "   " + opt + "\\n"; });
          }
          if (q.subQuestions && q.subQuestions.length > 0) {
            q.subQuestions.forEach(function(sub) {
              readableExam += "   " + sub.label + ". " + sub.content + "\\n";
              if (sub.options) {
                sub.options.forEach(function(sOpt) { readableExam += "      " + sOpt + "\\n"; });
              }
              if (sub.answer) answers.push("Câu " + q.id + " (" + sub.label + "): " + sub.answer);
            });
          } else if (q.answer) {
            answers.push("Câu " + q.id + ": " + q.answer);
          }
          readableExam += "\\n";
        });
      });
      summaryAnswers = answers.join(" | ");
    }

    // Đếm tổng số câu
    var totalQuestions = 0;
    if (data.data && data.data.sections) {
      data.data.sections.forEach(function(s) { totalQuestions += s.questions.length; });
    }
    
    // Ghi dữ liệu
    sheet.appendRow([
      new Date(), 
      data.grade || "", 
      data.period || "", 
      data.bookSet || "", 
      (data.data && data.data.header && data.data.header.title) ? data.data.header.title : "Đề thi Tin học",
      data.matrixSummary || "",
      totalQuestions,
      summaryAnswers,
      readableExam,
      JSON.stringify(data.data)
    ]);
    
    return ContentService.createTextOutput(JSON.stringify({
      status: "success", 
      message: "Đã lưu đề thi vào ngân hàng dữ liệu thành công!"
    })).setMimeType(ContentService.MimeType.JSON);
    
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      status: "error", 
      message: err.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet(e) {
  var action = e.parameter.action;
  
  if (action === "getMatrix") {
    try {
      var ss = SpreadsheetApp.getActiveSpreadsheet();
      var sheet = ss.getSheets()[0];
      var data = sheet.getDataRange().getValues();
      
      // Giả sử ma trận nằm ở cột cuối cùng (JSON)
      // Chúng ta sẽ lấy dòng cuối cùng có dữ liệu ma trận
      var matrixData = null;
      for (var i = data.length - 1; i >= 1; i--) {
        if (data[i][9]) { // Cột J (JSON) - Đã thay đổi từ 8 lên 9
          var examJson = JSON.parse(data[i][9]);
          if (examJson.matrix && examJson.matrix.length > 0) {
            matrixData = examJson.matrix;
            break;
          }
        }
      }
      
      if (matrixData) {
        return ContentService.createTextOutput(JSON.stringify({
          status: "success",
          data: matrixData
        })).setMimeType(ContentService.MimeType.JSON);
      } else {
        return ContentService.createTextOutput(JSON.stringify({
          status: "error",
          message: "Không tìm thấy dữ liệu ma trận trong trang tính."
        })).setMimeType(ContentService.MimeType.JSON);
      }
    } catch (err) {
      return ContentService.createTextOutput(JSON.stringify({
        status: "error",
        message: err.toString()
      })).setMimeType(ContentService.MimeType.JSON);
    }
  }

  return ContentService.createTextOutput("Kết nối thành công! Hệ thống ngân hàng đề thi đã sẵn sàng.")
    .setMimeType(ContentService.MimeType.TEXT);
}`;

export function Settings() {
  const [scriptUrl, setScriptUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    const savedUrl = localStorage.getItem('apps_script_url');
    const newDefaultUrl = 'https://script.google.com/macros/s/AKfycbzkE4RWENxS3tE1HyMZisLimwcdWHC0aLa4MhaSkzL9jHVisKXNLQBjGM5E8DfK5VigmA/exec';
    const oldDefaultUrl = 'https://script.google.com/macros/s/AKfycbxmw8VrQg0FwhcdvuDCQSaLkwPlQqsKLiT-7KQ1mA5Sf7waH9gz0IHCN3X6-TzEGcT7/exec';
    
    if (savedUrl && savedUrl !== oldDefaultUrl) {
      setScriptUrl(savedUrl);
    } else {
      setScriptUrl(newDefaultUrl);
      localStorage.setItem('apps_script_url', newDefaultUrl);
    }
  }, []);

  const handleSave = () => {
    localStorage.setItem('apps_script_url', scriptUrl);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const testConnection = async () => {
    if (!scriptUrl) return;
    setTesting(true);
    try {
      // Use a proxy-like approach or just open in new tab if CORS is an issue
      window.open(scriptUrl, '_blank');
      alert("Đang mở trang kiểm tra kết nối trong tab mới. Nếu bạn thấy dòng chữ 'Kết nối thành công', nghĩa là URL đã đúng.");
    } catch (err) {
      alert("Lỗi khi kiểm tra: " + err);
    } finally {
      setTesting(false);
    }
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(APPS_SCRIPT_CODE);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">Cài đặt hệ thống</h1>
        <p className="text-slate-500">Cấu hình kết nối với Google Apps Script để lưu trữ dữ liệu.</p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">Web App URL</h2>
            <a 
              href="https://script.google.com/home" 
              target="_blank" 
              rel="noopener noreferrer"
              className="text-sm text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
            >
              Mở Google Apps Script <ExternalLink size={14} />
            </a>
          </div>
          
          <div className="space-y-2">
            <label htmlFor="url" className="text-sm font-medium text-slate-700">
              Dán URL của Web App đã triển khai vào đây:
            </label>
            <div className="flex gap-2">
              <input
                id="url"
                type="text"
                value={scriptUrl}
                onChange={(e) => setScriptUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="flex-1 px-4 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
              />
              <button
                onClick={handleSave}
                className="px-4 py-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors flex items-center gap-2 font-medium"
              >
                {saved ? <Check size={18} /> : <Save size={18} />}
                {saved ? 'Đã lưu' : 'Lưu URL'}
              </button>
              <button
                onClick={testConnection}
                disabled={testing}
                className="px-4 py-2 bg-slate-100 text-slate-700 rounded-xl hover:bg-slate-200 transition-colors flex items-center gap-2 font-medium border border-slate-200"
              >
                <ExternalLink size={18} />
                Kiểm tra kết nối
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">Mã nguồn Apps Script</h2>
            <button
              onClick={copyToClipboard}
              className="text-sm px-3 py-1.5 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 transition-colors flex items-center gap-2 font-medium"
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? 'Đã sao chép' : 'Sao chép mã'}
            </button>
          </div>
          
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm text-blue-800 space-y-2">
            <p className="font-semibold">⚠️ Quan trọng để ghi được dữ liệu:</p>
            <ol className="list-decimal ml-4 space-y-1">
              <li>Mở file Google Sheet của bạn.</li>
              <li>Vào menu <strong>Tiện ích mở rộng (Extensions)</strong> &gt; <strong>Apps Script</strong>. (Đây là bước bắt buộc để Script kết nối đúng file).</li>
              <li>Dán đoạn mã dưới đây vào và nhấn <strong>Lưu</strong>.</li>
              <li>Nhấn <strong>Triển khai</strong> &gt; <strong>Triển khai mới</strong> &gt; Chọn <strong>Ứng dụng Web</strong>.</li>
            </ol>
          </div>

          <div className="relative group">
            <pre className="p-4 bg-slate-900 text-slate-100 rounded-xl text-sm overflow-x-auto font-mono leading-relaxed">
              {APPS_SCRIPT_CODE}
            </pre>
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
            <h3 className="text-sm font-semibold text-amber-800 mb-1">Lưu ý quan trọng khi triển khai:</h3>
            <ul className="text-xs text-amber-700 space-y-1 list-disc ml-4">
              <li>Chọn <strong>"Execute as: Me"</strong> (Thực thi dưới danh nghĩa: Tôi).</li>
              <li>Chọn <strong>"Who has access: Anyone"</strong> (Ai có quyền truy cập: Bất kỳ ai).</li>
              <li>Nhớ nhấn <strong>Authorize Access</strong> nếu được yêu cầu.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
