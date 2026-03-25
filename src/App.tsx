import React, { useState, useCallback, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Upload, 
  Brain, 
  BarChart3, 
  FileText, 
  Plus, 
  Settings as SettingsIcon, 
  Save, 
  Edit3, 
  Trash2, 
  ChevronDown, 
  ChevronUp, 
  CheckCircle2, 
  AlertCircle,
  PieChart,
  LogOut,
  Key,
  BookOpen,
  Calendar,
  Layers,
  Clock,
  FileSpreadsheet,
  Printer,
  FileDown,
  Download
} from 'lucide-react';
import { Document, Packer, Paragraph, TextRun, AlignmentType, Table, TableRow, TableCell, WidthType, VerticalAlign, HeightRule } from 'docx';
import { saveAs } from 'file-saver';
import { GoogleGenAI } from "@google/genai";
import { generateExamPrompt, examSchema } from './services/geminiService';
import { cn } from './lib/utils';
import { Settings } from './components/Settings';
import * as mammoth from 'mammoth';
import * as XLSX from 'xlsx';

// --- Types ---
type Grade = '3' | '4' | '5';
type Period = 'Cuối kì I' | 'Cuối năm';
type Structure = '1' | '2';

interface MatrixConfig {
  tnRatio: number;
  vdRatio: number;
  mcCount: number;
  tfCount: number;
  matchCount: number;
  fillCount: number;
  essayNB: number;
  essayTH: number;
  essayVD: number;
  practiceCount: number;
}

interface ExamQuestion {
  id: number;
  points: number;
  type: 'mc' | 'tf' | 'match' | 'fill' | 'essay' | 'practice';
  content: string;
  subQuestions?: {
    label: string;
    content: string;
    options?: string[];
    answer?: string;
  }[];
  options?: string[];
  answer?: string;
}

interface ExamSection {
  title: string;
  questions: ExamQuestion[];
}

interface MatrixRow {
  stt: number;
  topic: string;
  content: string;
  learningOutcome: string;
  lessons: number;
  ratio: number;
  mc: { nb: number; th: number; vd: number };
  tf: { nb: number; th: number; vd: number };
  match: { nb: number; th: number; vd: number };
  fill: { nb: number; th: number; vd: number };
  essay: { nb: number; th: number; vd: number };
  totalQuestions: number;
  totalPoints: number;
  percentage: number;
}

interface ExamData {
  header: {
    ubnd: string;
    school: string;
    title: string;
    subject: string;
    year: string;
    time: string;
  };
  sections: ExamSection[];
  matrix: MatrixRow[];
}

// --- Components ---

const Footer = () => (
  <footer className="bg-blue-600 text-white py-12 px-6 mt-20 no-print">
    <div className="max-w-7xl mx-auto flex flex-col items-center text-center space-y-6">
      <div className="flex flex-col items-center gap-4">
        <div className="bg-white p-3 rounded-2xl shadow-lg">
          <Brain className="w-10 h-10 text-blue-600" />
        </div>
        <div className="space-y-1">
          <h3 className="text-2xl md:text-3xl font-black tracking-tight uppercase">TRỢ LÝ TẠO ĐỀ - MA TRẬN</h3>
          <p className="text-sm font-medium opacity-80 italic tracking-wide">AI-Powered Primary IT Exam & Matrix Generator</p>
        </div>
      </div>
      
      <div className="space-y-2 pt-4 border-t border-white/10 w-full max-w-2xl">
        <p className="text-base font-medium">© 2026 Phát triển bởi <span className="font-black text-white">Vi Quỳnh Như</span></p>
        <p className="text-sm opacity-90">Trường PTDTBT Tiểu học Chí Cà – Xín Mần – Tuyên Quang</p>
        <p className="text-sm font-bold tracking-widest mt-2 opacity-90">SĐT: 0366 773 888</p>
      </div>

      <div className="bg-white/10 backdrop-blur-md px-8 py-3 rounded-full border border-white/20 flex items-center gap-3 text-sm font-bold shadow-xl">
        <CheckCircle2 className="w-5 h-5 text-emerald-400" />
        <span className="tracking-wide">"AI trong tay - tạo đề dễ ngay"</span>
      </div>
    </div>
  </footer>
);

export default function App() {
  const [apiKey, setApiKey] = useState<string>(localStorage.getItem('gemini_api_key') || '');
  const [isLoggedIn, setIsLoggedIn] = useState(!!localStorage.getItem('gemini_api_key'));
  const [activeTab, setActiveTab] = useState<'dashboard' | 'upload' | 'generate' | 'analyze' | 'preview' | 'settings'>('dashboard');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Config State
  const [grade, setGrade] = useState<Grade>('3');
  const [subject, setSubject] = useState<string>('Tin học');

  const allSubjects = [
    'Tin học',
    'Toán',
    'Tiếng Anh',
    'Khoa học',
    'Lịch sử & Địa lý',
    'Công nghệ'
  ];

  const subjects = grade === '3' 
    ? allSubjects.filter(s => s !== 'Lịch sử & Địa lý')
    : allSubjects;
  const [period, setPeriod] = useState<Period>('Cuối kì I');
  const [examTitle, setExamTitle] = useState('ĐỀ KIỂM TRA ĐỊNH KỲ CUỐI KÌ I');
  const [schoolYear, setSchoolYear] = useState('2025 - 2026');
  const [duration, setDuration] = useState('35 phút');
  const [bookSet, setBookSet] = useState('Kết nối tri thức');
  const [structure, setStructure] = useState<Structure>('1');
  const [showMatrix, setShowMatrix] = useState(false);
  const [matrix, setMatrix] = useState<MatrixConfig>({
    tnRatio: 60,
    vdRatio: 40,
    mcCount: 4,
    tfCount: 1,
    matchCount: 2,
    fillCount: 1,
    essayNB: 1,
    essayTH: 1,
    essayVD: 1,
    practiceCount: 1
  });

  const [files, setFiles] = useState<File[]>([]);
  const [sgkFiles, setSgkFiles] = useState<File[]>([]);
  const [sgkCatalog, setSgkCatalog] = useState<string>(localStorage.getItem('sgk_catalog') || '');
  const [examData, setExamData] = useState<ExamData | null>(null);
  const [matrixRows, setMatrixRows] = useState<any[]>([]);
  const [isEditing, setIsEditing] = useState(false);
  const [showAnswerKey, setShowAnswerKey] = useState(false);
  const [showMatrixView, setShowMatrixView] = useState(false);

  useEffect(() => {
    if (structure === '1') {
      if (grade === '3') {
        setMatrix({
          tnRatio: 60,
          vdRatio: 40,
          mcCount: 4,
          tfCount: 1,
          matchCount: 2,
          fillCount: 1,
          essayNB: 1,
          essayTH: 1,
          essayVD: 1,
          practiceCount: 1
        });
      } else if (grade === '4') {
        setMatrix({
          tnRatio: 60,
          vdRatio: 40,
          mcCount: 6,
          tfCount: 1,
          matchCount: 1,
          fillCount: 1,
          essayNB: 1,
          essayTH: 1,
          essayVD: 0,
          practiceCount: 1
        });
      } else if (grade === '5') {
        setMatrix({
          tnRatio: 50,
          vdRatio: 50,
          mcCount: 4,
          tfCount: 1,
          matchCount: 1,
          fillCount: 1,
          essayNB: 1,
          essayTH: 1,
          essayVD: 1,
          practiceCount: 1
        });
      }
    }
  }, [grade, structure]);

  const updateExamData = (sectionIdx: number, qIdx: number, field: string, value: any, subIdx?: number, optIdx?: number) => {
    if (!examData) return;
    const newData = JSON.parse(JSON.stringify(examData));
    const question = newData.sections[sectionIdx].questions[qIdx];

    if (subIdx !== undefined && question.subQuestions) {
      if (field === 'subContent') {
        question.subQuestions[subIdx].content = value;
      } else if (field === 'subOption' && optIdx !== undefined && question.subQuestions[subIdx].options) {
        question.subQuestions[subIdx].options[optIdx] = value;
      }
    } else if (optIdx !== undefined && question.options) {
      question.options[optIdx] = value;
    } else {
      question[field] = value;
    }
    setExamData(newData);
  };

  const downloadAnswerKey = () => {
    if (!examData) return;
    let content = `HƯỚNG DẪN CHẤM VÀ ĐÁP ÁN\n`;
    content += `MÔN: ${examData.header.subject.replace(/^MÔN:\s*/i, '').replace(/\s*-\s*LỚP\s*\d+$/i, '')} - LỚP ${grade}\n`;
    content += `${examData.header.title}\n`;
    content += `NĂM HỌC: ${examData.header.year.replace(/^NĂM HỌC:\s*/i, '')}\n\n`;
    content += `Câu\tĐáp án / Hướng dẫn chấm\tĐiểm\n`;
    content += `--------------------------------------------------\n`;

    examData.sections.forEach(section => {
      section.questions.forEach(q => {
        let answerText = "";
        if (q.type === 'mc' && q.subQuestions) {
          answerText = q.subQuestions.map((sub: any) => `${sub.label}. ${sub.answer || "(Trống)"}`).join('; ');
        } else if (q.type === 'tf' && q.subQuestions) {
          answerText = q.subQuestions.map((sub: any) => `${sub.label}. ${sub.answer || "(Trống)"}`).join('; ');
        } else if (q.type === 'tf') {
          answerText = q.answer || "(Trống)";
        } else if (q.type === 'match') {
          answerText = q.answer || "(Trống)";
        } else if (q.type === 'fill') {
          answerText = q.answer || "(Trống)";
        } else if (q.type === 'essay' || q.type === 'practice') {
          answerText = q.answer || "Hướng dẫn chấm chi tiết...";
        } else {
          answerText = q.answer || "(Trống)";
        }
        content += `${q.id}\t${answerText}\t${q.points}\n`;
      });
    });

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Dap_an_${subject.replace(/\s+/g, '_')}_Lop_${grade}_${period.replace(/\s+/g, '_')}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (apiKey.trim()) {
      localStorage.setItem('gemini_api_key', apiKey);
      setIsLoggedIn(true);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('gemini_api_key');
    setApiKey('');
    setIsLoggedIn(false);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setFiles(prev => [...prev, ...Array.from(e.target.files!)]);
    }
  };

  const handleSgkFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setSgkFiles(prev => [...prev, ...Array.from(e.target.files!)]);
    }
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const base64 = (reader.result as string).split(',')[1];
        resolve(base64);
      };
      reader.onerror = error => reject(error);
    });
  };

  const processSgkFiles = async (): Promise<any[]> => {
    const parts: any[] = [];
    for (const file of sgkFiles) {
      const type = file.type;
      if (type.startsWith('image/') || type === 'application/pdf') {
        const base64 = await fileToBase64(file);
        parts.push({
          inlineData: {
            data: base64,
            mimeType: type
          }
        });
      } else if (type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
        const arrayBuffer = await file.arrayBuffer();
        const result = await mammoth.extractRawText({ arrayBuffer });
        parts.push({ text: `Nội dung từ file Word ${file.name}: ${result.value}` });
      } else if (type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' || type === 'application/vnd.ms-excel') {
        const arrayBuffer = await file.arrayBuffer();
        const workbook = XLSX.read(arrayBuffer);
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const csv = XLSX.utils.sheet_to_csv(worksheet);
        parts.push({ text: `Nội dung từ file Excel ${file.name}: ${csv}` });
      } else {
        // Fallback for text files or others
        const text = await file.text();
        parts.push({ text: `Nội dung từ file ${file.name}: ${text}` });
      }
    }
    return parts;
  };

  const generateAIExam = async (isReview: boolean = false) => {
    setLoading(true);
    setError(null);
    try {
      localStorage.setItem('sgk_catalog', sgkCatalog);
      const ai = new GoogleGenAI({ apiKey });
      
      // Process SGK files
      const sgkParts = await processSgkFiles();
      
      const fileContext = files.length > 0 
        ? `Sử dụng nội dung từ các tài liệu đã tải lên: ${files.map(f => f.name).join(', ')}. Hãy tạo câu hỏi bám sát kiến thức trong các tài liệu này.`
        : "Tài liệu tham khảo từ chương trình chuẩn của bộ sách đã chọn.";

      const prompt = generateExamPrompt({ 
        grade, 
        subject, 
        period, 
        examTitle,
        schoolYear,
        duration,
        structure, 
        matrix, 
        bookSet, 
        sgkCatalog, 
        matrixRows 
      }, fileContext, isReview);
      
      const contentsParts: any[] = [];
      if (sgkParts.length > 0) {
        contentsParts.push({ text: "Dưới đây là các tài liệu danh mục SGK (Mục lục) để bạn ánh xạ Chủ đề và Bài học:" });
        contentsParts.push(...sgkParts);
      }
      contentsParts.push({ text: prompt });

      const model = ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: { parts: contentsParts },
        config: {
          responseMimeType: "application/json",
          responseSchema: examSchema as any
        }
      });

      const response = await model;
      const data = JSON.parse(response.text || '{}');
      setExamData(data);
      setActiveTab('preview');
    } catch (err: any) {
      setError(err.message || "Có lỗi xảy ra khi tạo đề");
    } finally {
      setLoading(false);
    }
  };

  const saveToGoogleSheets = async () => {
    const scriptUrl = localStorage.getItem('apps_script_url');
    if (!scriptUrl) {
      alert("Vui lòng cấu hình Web App URL trong phần Cài đặt trước khi lưu.");
      setActiveTab('settings');
      return;
    }

    if (!examData) {
      alert("Chưa có dữ liệu đề thi để lưu.");
      return;
    }

    setLoading(true);
    try {
      // We use text/plain to avoid preflight CORS requests which can be tricky with Apps Script
      const payload = {
        action: 'save',
        grade,
        period,
        bookSet,
        matrixSummary: `${matrix.tnRatio}% TN - ${matrix.vdRatio}% VD`,
        data: examData,
        timestamp: new Date().toISOString()
      };

      // Try sending with default fetch
      await fetch(scriptUrl, {
        method: 'POST',
        mode: 'no-cors', // Essential for Apps Script to avoid redirect CORS issues in browser
        headers: {
          'Content-Type': 'text/plain',
        },
        body: JSON.stringify(payload),
      });

      alert("Đã gửi yêu cầu lưu dữ liệu! Vui lòng kiểm tra Google Sheets của bạn sau vài giây.\n\nLưu ý: Nếu không thấy dữ liệu, hãy đảm bảo bạn đã chọn 'Anyone' (Bất kỳ ai) khi triển khai Apps Script.");
    } catch (err: any) {
      console.error("Lỗi khi lưu:", err);
      alert("Có lỗi xảy ra khi kết nối với Google Apps Script: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const downloadWord = async () => {
    if (!examData) return;

    try {
      const doc = new Document({
        sections: [{
          properties: {},
          children: [
            // Header
            new Paragraph({
              children: [
                new TextRun({ text: "ỦY BAN NHÂN DÂN XÃ ....................", size: 24 }),
              ],
              alignment: AlignmentType.CENTER,
            }),
            new Paragraph({
              children: [
                new TextRun({ text: "TRƯỜNG: ...........................................", bold: true, size: 24 }),
              ],
              alignment: AlignmentType.CENTER,
            }),
            new Paragraph({ children: [new TextRun({ text: "" })] }),
            new Paragraph({
              children: [
                new TextRun({ text: examData.header.title.toUpperCase(), bold: true, size: 28 }),
              ],
              alignment: AlignmentType.CENTER,
            }),
            new Paragraph({
              children: [
                new TextRun({ text: `MÔN: ${examData.header.subject.replace(/^MÔN:\s*/i, '').replace(/\s*-\s*LỚP\s*\d+$/i, '').toUpperCase()} - LỚP ${grade}`, bold: true, size: 24 }),
              ],
              alignment: AlignmentType.CENTER,
            }),
            new Paragraph({
              children: [
                new TextRun({ text: `NĂM HỌC: ${examData.header.year.replace(/^NĂM HỌC:\s*/i, '').toUpperCase()}`, bold: true, size: 24 }),
              ],
              alignment: AlignmentType.CENTER,
            }),
            new Paragraph({
              children: [
                new TextRun({ text: `Thời gian làm bài: ${examData.header.time.replace(/^Thời gian:\s*/i, '')}`, italics: true, size: 22 }),
              ],
              alignment: AlignmentType.CENTER,
            }),
            new Paragraph({ children: [new TextRun({ text: "" })] }),
            new Paragraph({
              children: [
                new TextRun({ text: `Họ và tên học sinh: ......................................................................... Lớp: ...................`, bold: true, size: 24 }),
              ],
            }),
            new Paragraph({ children: [new TextRun({ text: "" })] }),

            // Grading Table
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [
                new TableRow({
                  children: [
                    new TableCell({
                      children: [new Paragraph({ children: [new TextRun({ text: "Phần ghi điểm", bold: true, size: 24 })], alignment: AlignmentType.CENTER })],
                      columnSpan: 2,
                      verticalAlign: VerticalAlign.CENTER,
                    }),
                    new TableCell({
                      children: [new Paragraph({ children: [new TextRun({ text: "Nhận xét của giáo viên", bold: true, size: 24 })], alignment: AlignmentType.CENTER })],
                      rowSpan: 2,
                      verticalAlign: VerticalAlign.CENTER,
                    }),
                  ],
                }),
                new TableRow({
                  children: [
                    new TableCell({
                      children: [new Paragraph({ children: [new TextRun({ text: "Bằng số", bold: true, size: 24 })], alignment: AlignmentType.CENTER })],
                    }),
                    new TableCell({
                      children: [new Paragraph({ children: [new TextRun({ text: "Bằng chữ", bold: true, size: 24 })], alignment: AlignmentType.CENTER })],
                    }),
                  ],
                }),
                new TableRow({
                  height: { value: 1000, rule: HeightRule.ATLEAST },
                  children: [
                    new TableCell({ children: [] }),
                    new TableCell({ children: [] }),
                    new TableCell({ children: [] }),
                  ],
                }),
              ],
            }),
            new Paragraph({ children: [new TextRun({ text: "" })] }),

            // Questions
            ...examData.sections.flatMap(section => [
              new Paragraph({
                children: [new TextRun({ text: section.title.toUpperCase(), bold: true, size: 26 })],
                spacing: { before: 400, after: 200 },
              }),
              ...section.questions.flatMap(q => {
                const qParagraphs = [
                  new Paragraph({
                    children: [
                      new TextRun({ text: `Câu ${q.id} (${q.points} điểm): `, bold: true }),
                      new TextRun({ text: q.type === 'fill' ? "Em hãy chọn từ thích hợp để điền vào chỗ trống:" : q.content.replace(/^[:\s]+/, '') }),
                    ],
                    spacing: { before: 200 },
                  })
                ];

                if (q.type === 'mc' && q.subQuestions) {
                  q.subQuestions.forEach(sub => {
                    qParagraphs.push(new Paragraph({
                      children: [new TextRun({ text: `${sub.label}. ${sub.content}` })],
                      indent: { left: 720 },
                    }));
                    if (sub.options) {
                      sub.options.forEach(opt => {
                        qParagraphs.push(new Paragraph({
                          children: [new TextRun({ text: opt })],
                          indent: { left: 1440 },
                        }));
                      });
                    }
                  });
                } else if (q.options) {
                  if (q.type === 'match') {
                    q.options.forEach(opt => {
                      qParagraphs.push(new Paragraph({
                        children: [new TextRun({ text: opt })],
                        indent: { left: 720 },
                      }));
                    });
                  } else if (q.type === 'fill') {
                    qParagraphs.push(new Paragraph({
                      children: [new TextRun({ text: `Từ gợi ý: ${q.options.join(', ')}`, italics: true })],
                      indent: { left: 720 },
                    }));
                    qParagraphs.push(new Paragraph({
                      children: [new TextRun({ text: q.content })],
                      indent: { left: 720 },
                    }));
                  } else {
                    q.options.forEach(opt => {
                      qParagraphs.push(new Paragraph({
                        children: [new TextRun({ text: opt })],
                        indent: { left: 720 },
                      }));
                    });
                  }
                }

                if (q.type === 'essay' || q.type === 'practice') {
                  qParagraphs.push(new Paragraph({ children: [new TextRun({ text: "" })] }));
                  qParagraphs.push(new Paragraph({ children: [new TextRun({ text: "................................................................................................................................................................" })] }));
                  qParagraphs.push(new Paragraph({ children: [new TextRun({ text: "................................................................................................................................................................" })] }));
                }

                return qParagraphs;
              })
            ])
          ],
        }],
      });

      const blob = await Packer.toBlob(doc);
      saveAs(blob, `De_thi_${subject.replace(/\s+/g, '_')}_Lop_${grade}_${period.replace(/\s+/g, '_')}.docx`);
    } catch (err) {
      console.error("Lỗi khi tải file Word:", err);
      alert("Có lỗi xảy ra khi tạo file Word.");
    }
  };

  const importMatrixFromSheets = async () => {
    const scriptUrl = localStorage.getItem('apps_script_url');
    if (!scriptUrl) {
      alert("Vui lòng cấu hình Web App URL trong phần Cài đặt.");
      setActiveTab('settings');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${scriptUrl}?action=getMatrix`);
      const text = await response.text();
      // Apps Script might return a string if it's not JSON
      try {
        const result = JSON.parse(text);
        if (result.status === 'success' && result.data) {
          setMatrixRows(result.data);
          setStructure('2');
          setShowMatrix(true);
          alert("Đã nhập ma trận chi tiết từ Google Sheets thành công!");
        } else {
          alert("Không tìm thấy dữ liệu ma trận hoặc có lỗi: " + (result.message || "Lỗi không xác định"));
        }
      } catch (e) {
        alert("Dữ liệu từ Google Sheets không đúng định dạng JSON. Hãy đảm bảo bạn đã cập nhật mã Apps Script mới nhất.");
      }
    } catch (err: any) {
      alert("Lỗi khi kết nối: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-blue-900 flex items-center justify-center p-4 font-sans">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-3xl shadow-2xl p-8 w-full max-w-md border border-blue-200"
        >
          <div className="text-center mb-8">
            <div className="bg-blue-100 w-20 h-20 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Brain className="w-12 h-12 text-blue-600" />
            </div>
            <h1 className="text-3xl font-bold text-blue-900 mb-2 uppercase">TRỢ LÝ TẠO ĐỀ - MA TRẬN</h1>
            <p className="text-gray-500 italic">AI-Powered Primary IT Exam & Matrix Generator</p>
          </div>
          
          <form onSubmit={handleLogin} className="space-y-6">
            <div className="space-y-2">
              <label className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                <Key className="w-4 h-4" /> Gemini API Key
              </label>
              <input 
                type="password" 
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Nhập mã API của bạn..."
                className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                required
              />
            </div>
            <button 
              type="submit"
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-4 rounded-xl shadow-lg shadow-blue-200 transition-all flex items-center justify-center gap-2"
            >
              Đăng nhập <CheckCircle2 className="w-5 h-5" />
            </button>
          </form>
          
          <div className="mt-8 text-center text-xs text-gray-400 italic">
            "AI trong tay - tạo đề dễ ngay"
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-blue-50 flex flex-col font-sans text-gray-900">
      {/* Header */}
      <header className="bg-blue-600 text-white shadow-lg sticky top-0 z-50 no-print">
        <div className="max-w-7xl mx-auto px-4 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3 cursor-pointer" onClick={() => setActiveTab('dashboard')}>
            <div className="bg-white p-2 rounded-xl">
              <Brain className="w-8 h-8 text-blue-600" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight uppercase">TRỢ LÝ TẠO ĐỀ - MA TRẬN</h1>
              <p className="text-[10px] text-blue-100 uppercase tracking-widest font-semibold">AI-Powered Primary IT Exam & Matrix Generator</p>
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setActiveTab('settings')}
              className={cn(
                "flex items-center gap-2 px-4 py-2 rounded-lg transition-colors text-sm font-medium",
                activeTab === 'settings' ? "bg-blue-700" : "hover:bg-blue-700"
              )}
            >
              <SettingsIcon className="w-4 h-4" /> Cài đặt
            </button>
            <button 
              onClick={handleLogout}
              className="flex items-center gap-2 px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
            >
              <LogOut className="w-4 h-4" /> Đăng xuất
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-grow max-w-7xl w-full mx-auto p-4 md:p-8">
        <AnimatePresence mode="wait">
          {activeTab === 'dashboard' && (
            <motion.div 
              key="dashboard"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="max-w-6xl mx-auto pt-8"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
                <DashboardButton 
                  icon={<Upload className="w-8 h-8" />}
                  title="Thư viện tài liệu"
                  desc="Quản lý giáo án, SGK làm nguồn dữ liệu"
                  color="bg-emerald-500"
                  onClick={() => setActiveTab('upload')}
                />
                <DashboardButton 
                  icon={<Brain className="w-8 h-8" />}
                  title="Tạo đề bằng AI"
                  desc="Tạo ma trận và đề thi chuẩn kiến thức"
                  color="bg-blue-600"
                  onClick={() => setActiveTab('generate')}
                />
                <DashboardButton 
                  icon={<BarChart3 className="w-8 h-8" />}
                  title="Phân tích kết quả"
                  desc="Thống kê điểm và đánh giá năng lực"
                  color="bg-amber-500"
                  onClick={() => setActiveTab('analyze')}
                />
              </div>

              <div className="bg-white rounded-[2rem] p-8 shadow-sm border border-gray-100">
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-3">
                    <div className="bg-blue-50 p-2 rounded-xl">
                      <Clock className="w-5 h-5 text-blue-600" />
                    </div>
                    <h4 className="font-bold text-gray-900 text-lg">
                      Tài liệu đã sẵn sàng ({files.length})
                    </h4>
                  </div>
                  <button onClick={() => setActiveTab('upload')} className="text-blue-600 font-bold text-sm hover:text-blue-700 transition-colors">
                    Quản lý thư viện →
                  </button>
                </div>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {files.length > 0 ? (
                    files.slice(0, 8).map((f, i) => (
                      <div key={i} className="bg-gray-50 p-4 rounded-xl border border-transparent hover:border-blue-200 hover:bg-white hover:shadow-md transition-all flex items-center gap-3 group">
                        <div className="bg-white p-2 rounded-lg shadow-sm group-hover:bg-blue-50 transition-colors">
                          <FileText className="w-4 h-4 text-blue-500" />
                        </div>
                        <div className="truncate">
                          <p className="text-xs font-bold text-gray-900 truncate">{f.name}</p>
                          <p className="text-[10px] text-emerald-600 font-bold uppercase tracking-wider">Sẵn sàng</p>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="col-span-full py-12 text-center bg-gray-50 rounded-2xl border border-dashed border-gray-200">
                      <div className="bg-white w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-3 shadow-sm">
                        <FileText className="w-6 h-6 text-gray-300" />
                      </div>
                      <p className="text-gray-500 text-sm">Chưa có tài liệu nào trong thư viện.</p>
                      <button onClick={() => setActiveTab('upload')} className="mt-4 text-blue-600 font-bold text-xs hover:underline">Tải tài liệu ngay</button>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'upload' && (
            <motion.div 
              key="upload"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              className="bg-white rounded-3xl shadow-xl p-8 max-w-4xl mx-auto"
            >
              <div className="flex items-center justify-between mb-8">
                <h2 className="text-2xl font-bold text-blue-900 flex items-center gap-2">
                  <Upload className="w-6 h-6" /> Tải tài liệu làm nguồn tạo đề
                </h2>
                <button onClick={() => setActiveTab('dashboard')} className="text-gray-400 hover:text-gray-600">
                  Quay lại
                </button>
              </div>

              <div className="border-2 border-dashed border-blue-200 rounded-3xl p-12 text-center hover:border-blue-400 transition-all cursor-pointer bg-blue-50/30 group">
                <input type="file" multiple onChange={handleFileUpload} className="hidden" id="file-upload" />
                <label htmlFor="file-upload" className="cursor-pointer">
                  <div className="bg-white w-20 h-20 rounded-2xl shadow-md flex items-center justify-center mx-auto mb-4 group-hover:scale-110 transition-transform">
                    <Plus className="w-10 h-10 text-blue-600" />
                  </div>
                  <p className="text-lg font-semibold text-blue-900">Kéo thả hoặc nhấp để tải lên</p>
                  <p className="text-sm text-gray-500 mt-2">Hỗ trợ: .docx, .pdf, .xlsx, .pptx, .mp4</p>
                </label>
              </div>

              {files.length > 0 && (
                <div className="mt-8 space-y-3">
                  <h3 className="font-bold text-gray-700">Tài liệu đã tải ({files.length})</h3>
                  {files.map((f, i) => (
                    <div key={i} className="flex items-center justify-between bg-gray-50 p-4 rounded-xl border border-gray-100">
                      <div className="flex items-center gap-3">
                        <FileText className="w-5 h-5 text-blue-500" />
                        <span className="text-sm font-medium">{f.name}</span>
                      </div>
                      <button onClick={() => setFiles(files.filter((_, idx) => idx !== i))} className="text-red-400 hover:text-red-600">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              
              <div className="mt-10 flex justify-end">
                <button 
                  onClick={() => setActiveTab('generate')}
                  className="bg-blue-600 text-white px-8 py-3 rounded-xl font-bold shadow-lg hover:bg-blue-700 transition-all"
                >
                  Tiếp tục tạo đề
                </button>
              </div>
            </motion.div>
          )}

          {activeTab === 'generate' && (
            <motion.div 
              key="generate"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="max-w-5xl mx-auto space-y-8"
            >
              <div className="bg-white rounded-[2rem] shadow-sm border border-gray-100 overflow-hidden">
                <div className="bg-blue-600 p-6 text-white flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="bg-white/20 p-2 rounded-xl backdrop-blur-sm">
                      <SettingsIcon className="w-6 h-6" />
                    </div>
                    <div>
                      <h2 className="text-xl font-bold">Cấu hình đề thi</h2>
                      <p className="text-blue-100 text-xs">Thiết lập các thông số cơ bản cho đề kiểm tra</p>
                    </div>
                  </div>
                  <button onClick={() => setActiveTab('dashboard')} className="text-blue-100 hover:text-white text-sm font-medium">Quay lại Dashboard</button>
                </div>

                <div className="p-8 space-y-10">
                  {/* Section 1: Thông tin chung */}
                  <section>
                    <h3 className="text-sm font-black text-gray-400 uppercase tracking-widest mb-6 flex items-center gap-2">
                      <span className="w-8 h-[1px] bg-gray-200"></span>
                      Thông tin chung
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      <div className="space-y-2">
                        <label className="text-xs font-bold text-gray-500 flex items-center gap-2">
                          <Layers className="w-3.5 h-3.5" /> Môn học
                        </label>
                        <select 
                          value={subject}
                          onChange={(e) => setSubject(e.target.value)}
                          className="w-full p-3 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50/50 text-sm font-medium"
                        >
                          {subjects.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>

                      <div className="space-y-2">
                        <label className="text-xs font-bold text-gray-500 flex items-center gap-2">
                          <BookOpen className="w-3.5 h-3.5" /> Bộ sách
                        </label>
                        <select 
                          value={bookSet}
                          onChange={(e) => setBookSet(e.target.value)}
                          className="w-full p-3 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50/50 text-sm font-medium"
                        >
                          <option>Kết nối tri thức</option>
                          <option>Cánh diều</option>
                          <option>Chân trời sáng tạo</option>
                        </select>
                      </div>

                      <div className="space-y-2">
                        <label className="text-xs font-bold text-gray-500 flex items-center gap-2">
                          <Layers className="w-3.5 h-3.5" /> Lớp
                        </label>
                        <div className="flex gap-2">
                          {['3', '4', '5'].map(l => (
                            <button 
                              key={l}
                              onClick={() => {
                                setGrade(l as Grade);
                                if (l === '3' && subject === 'Lịch sử & Địa lý') {
                                  setSubject('Tin học');
                                }
                              }}
                              className={cn(
                                "flex-1 py-2.5 rounded-xl font-bold transition-all text-sm",
                                grade === l ? "bg-blue-600 text-white shadow-md" : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                              )}
                            >
                              Lớp {l}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label className="text-xs font-bold text-gray-500 flex items-center gap-2">
                          <Calendar className="w-3.5 h-3.5" /> Thời điểm
                        </label>
                        <div className="flex gap-2">
                          {['Cuối kì I', 'Cuối năm'].map(p => (
                            <button 
                              key={p}
                              onClick={() => {
                                setPeriod(p as Period);
                                setExamTitle(`ĐỀ KIỂM TRA ĐỊNH KỲ ${p.toUpperCase()}`);
                              }}
                              className={cn(
                                "flex-1 py-2.5 rounded-xl font-bold transition-all text-xs",
                                period === p ? "bg-blue-600 text-white shadow-md" : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                              )}
                            >
                              {p}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2 md:col-span-2">
                        <label className="text-xs font-bold text-gray-500 flex items-center gap-2">
                          <FileText className="w-3.5 h-3.5" /> Tên đề kiểm tra
                        </label>
                        <input 
                          type="text"
                          value={examTitle}
                          onChange={(e) => setExamTitle(e.target.value)}
                          placeholder="Ví dụ: ĐỀ KIỂM TRA ĐỊNH KỲ CUỐI KÌ I"
                          className="w-full p-3 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50/50 text-sm font-medium"
                        />
                      </div>

                      <div className="space-y-2">
                        <label className="text-xs font-bold text-gray-500 flex items-center gap-2">
                          <Calendar className="w-3.5 h-3.5" /> Năm học
                        </label>
                        <input 
                          type="text"
                          value={schoolYear}
                          onChange={(e) => setSchoolYear(e.target.value)}
                          placeholder="Ví dụ: 2025 - 2026"
                          className="w-full p-3 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50/50 text-sm font-medium"
                        />
                      </div>

                      <div className="space-y-2">
                        <label className="text-xs font-bold text-gray-500 flex items-center gap-2">
                          <Clock className="w-3.5 h-3.5" /> Thời gian làm bài
                        </label>
                        <input 
                          type="text"
                          value={duration}
                          onChange={(e) => setDuration(e.target.value)}
                          placeholder="Ví dụ: 35 phút"
                          className="w-full p-3 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50/50 text-sm font-medium"
                        />
                      </div>

                      <div className="space-y-2">
                        <label className="text-xs font-bold text-gray-500 flex items-center gap-2">
                          <SettingsIcon className="w-3.5 h-3.5" /> Cấu trúc đề
                        </label>
                        <select 
                          value={structure}
                          onChange={(e) => setStructure(e.target.value as Structure)}
                          className="w-full p-3 rounded-xl border border-gray-200 outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50/50 text-sm font-medium"
                        >
                          <option value="1">Cấu trúc 1 (Mặc định)</option>
                          <option value="2">Cấu trúc 2 (Tùy chỉnh ma trận)</option>
                        </select>
                      </div>
                    </div>
                  </section>

                  {/* Section 2: Tài liệu & Nội dung */}
                  <section>
                    <div className="flex items-center justify-between mb-6">
                      <h3 className="text-sm font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                        <span className="w-8 h-[1px] bg-gray-200"></span>
                        Tài liệu & Nội dung
                      </h3>
                      <div className="flex items-center gap-2 text-[10px] font-bold text-blue-600 bg-blue-50 px-3 py-1 rounded-full border border-blue-100">
                        <AlertCircle className="w-3 h-3" /> Tải lên Kế hoạch, SGK, CT 2018
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                      {/* SGK Catalog */}
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-bold text-gray-500 flex items-center gap-2">
                            <BookOpen className="w-3.5 h-3.5" /> Danh mục Chủ đề & Bài học (SGK)
                          </label>
                        </div>
                        <textarea 
                          value={sgkCatalog}
                          onChange={(e) => setSgkCatalog(e.target.value)}
                          placeholder="Dán mục lục sách giáo khoa vào đây để AI gán đúng chủ đề cho câu hỏi..."
                          className="w-full p-4 rounded-2xl border border-gray-200 outline-none focus:ring-2 focus:ring-blue-500 min-h-[150px] text-sm bg-gray-50/50"
                        />
                        <div className="flex items-center gap-4">
                          <div className="relative flex-grow">
                            <input type="file" multiple onChange={handleSgkFileUpload} className="absolute inset-0 opacity-0 cursor-pointer" id="sgk-file-upload" accept="image/*,.pdf,.doc,.docx,.xls,.xlsx" />
                            <div className="flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-50 text-blue-600 rounded-xl text-xs font-bold border border-blue-100 hover:bg-blue-100 transition-all">
                              <Upload className="w-3.5 h-3.5" /> Tải file mục lục
                            </div>
                          </div>
                          {sgkFiles.length > 0 && (
                            <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-1 rounded-md border border-emerald-100">
                              {sgkFiles.length} file đã chọn
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Source Documents */}
                      <div className="space-y-4">
                        <label className="text-xs font-bold text-gray-500 flex items-center gap-2">
                          <FileText className="w-3.5 h-3.5" /> Tài liệu nguồn (Tùy chọn)
                        </label>
                        <div className="border-2 border-dashed border-gray-200 rounded-2xl p-6 text-center hover:border-blue-300 transition-all cursor-pointer bg-gray-50/50 group relative min-h-[150px] flex flex-col justify-center">
                          <input type="file" multiple onChange={handleFileUpload} className="absolute inset-0 opacity-0 cursor-pointer" id="inline-file-upload" />
                          <div className="flex flex-col items-center">
                            <Plus className="w-6 h-6 text-gray-400 mb-2 group-hover:scale-110 transition-transform group-hover:text-blue-500" />
                            <p className="text-xs font-bold text-gray-600 group-hover:text-blue-600">Thêm tài liệu bài học</p>
                            <p className="text-[10px] text-gray-400 mt-1">AI sẽ bám sát nội dung này</p>
                          </div>
                        </div>
                        {files.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {files.slice(0, 3).map((f, i) => (
                              <div key={i} className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-gray-100 text-[10px] font-medium shadow-sm">
                                <FileText className="w-3 h-3 text-blue-500" />
                                <span className="truncate max-w-[100px]">{f.name}</span>
                                <button onClick={() => setFiles(files.filter((_, idx) => idx !== i))} className="text-red-400 hover:text-red-600">
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            ))}
                            {files.length > 3 && <span className="text-[10px] text-gray-400 self-center">+{files.length - 3} khác</span>}
                          </div>
                        )}
                      </div>
                    </div>
                  </section>

                  {/* Section 3: Ma trận đề thi */}
                  <section>
                    <div className="flex items-center justify-between mb-6">
                      <h3 className="text-sm font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                        <span className="w-8 h-[1px] bg-gray-200"></span>
                        Ma trận đề thi
                      </h3>
                      <button 
                        onClick={importMatrixFromSheets}
                        className="flex items-center gap-2 text-emerald-600 text-[10px] font-black uppercase tracking-wider hover:text-emerald-700 transition-colors bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-100"
                      >
                        <FileSpreadsheet className="w-3 h-3" /> Nhập từ Sheets
                      </button>
                    </div>

                    <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100">
                      <div className="flex items-center justify-between mb-6">
                        <button 
                          onClick={() => setShowMatrix(!showMatrix)}
                          className="flex items-center gap-2 text-blue-600 font-bold text-sm hover:text-blue-700 transition-colors"
                        >
                          {showMatrix ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />} 
                          {structure === '1' ? 'Xem ma trận mặc định' : 'Tùy chỉnh ma trận chi tiết'}
                        </button>
                        <div className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-xl shadow-sm">
                          <BarChart3 className="w-4 h-4" />
                          <span className="text-xs font-bold">Tổng điểm: {(
                            matrix.mcCount * 0.5 + 
                            matrix.tfCount * 1 + 
                            matrix.matchCount * 1 + 
                            matrix.fillCount * 1 + 
                            matrix.essayNB * 1 + 
                            matrix.essayTH * 1 + 
                            matrix.essayVD * 1 + 
                            matrix.practiceCount * (grade === '3' ? 1 : grade === '4' ? 2 : 2)
                          ).toFixed(1)} / 10</span>
                        </div>
                      </div>

                      <AnimatePresence>
                        {showMatrix && (
                          <motion.div 
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="overflow-hidden"
                          >
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-4 border-t border-gray-200">
                              <div className="space-y-4">
                                <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Tỉ lệ mức độ</h4>
                                <div className="space-y-3">
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-gray-600">Trắc nghiệm (%)</span>
                                    <input 
                                      type="number" 
                                      value={matrix.tnRatio}
                                      onChange={(e) => setMatrix({...matrix, tnRatio: Number(e.target.value)})}
                                      className="w-16 p-2 rounded-lg border border-gray-200 outline-none text-xs font-bold text-center focus:ring-2 focus:ring-blue-500"
                                      disabled={structure === '1'}
                                    />
                                  </div>
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-gray-600">Vận dụng (%)</span>
                                    <input 
                                      type="number" 
                                      value={matrix.vdRatio}
                                      onChange={(e) => setMatrix({...matrix, vdRatio: Number(e.target.value)})}
                                      className="w-16 p-2 rounded-lg border border-gray-200 outline-none text-xs font-bold text-center focus:ring-2 focus:ring-blue-500"
                                      disabled={structure === '1'}
                                    />
                                  </div>
                                </div>
                              </div>

                              <div className="space-y-4 md:col-span-2">
                                <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Số lượng câu hỏi</h4>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                                  <MatrixInput label="Nhiều lựa chọn" value={matrix.mcCount} onChange={(v) => setMatrix({...matrix, mcCount: v})} disabled={structure === '1'} />
                                  <MatrixInput label="Đúng / Sai" value={matrix.tfCount} onChange={(v) => setMatrix({...matrix, tfCount: v})} disabled={structure === '1'} />
                                  <MatrixInput label="Nối cột" value={matrix.matchCount} onChange={(v) => setMatrix({...matrix, matchCount: v})} disabled={structure === '1'} />
                                  <MatrixInput label="Điền khuyết" value={matrix.fillCount} onChange={(v) => setMatrix({...matrix, fillCount: v})} disabled={structure === '1'} />
                                  <MatrixInput label="Tự luận NB" value={matrix.essayNB} onChange={(v) => setMatrix({...matrix, essayNB: v})} disabled={structure === '1'} />
                                  <MatrixInput label="Tự luận TH" value={matrix.essayTH} onChange={(v) => setMatrix({...matrix, essayTH: v})} disabled={structure === '1'} />
                                  <MatrixInput label="Tự luận VD" value={matrix.essayVD} onChange={(v) => setMatrix({...matrix, essayVD: v})} disabled={structure === '1'} />
                                  <MatrixInput label="Thực hành" value={matrix.practiceCount} onChange={(v) => setMatrix({...matrix, practiceCount: v})} disabled={structure === '1'} />
                                </div>
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </section>
                </div>

                <div className="bg-gray-50 p-8 border-t border-gray-100 flex flex-col items-center gap-6">
                  <button 
                    onClick={() => generateAIExam()}
                    disabled={loading}
                    className={cn(
                      "w-full md:w-auto px-16 py-4 rounded-2xl font-black text-lg shadow-xl transition-all flex items-center justify-center gap-3 uppercase tracking-wider",
                      loading ? "bg-gray-400 cursor-not-allowed" : "bg-blue-600 hover:bg-blue-700 text-white hover:shadow-blue-200 hover:-translate-y-1"
                    )}
                  >
                    {loading ? (
                      <>
                        <div className="w-6 h-6 border-4 border-white border-t-transparent rounded-full animate-spin" />
                        Đang tạo đề...
                      </>
                    ) : (
                      <>
                        <Brain className="w-6 h-6" /> Bắt đầu tạo đề
                      </>
                    )}
                  </button>

                  {error && (
                    <div className="flex items-center gap-2 text-red-600 text-xs font-bold bg-red-50 px-4 py-2 rounded-xl border border-red-100">
                      <AlertCircle className="w-4 h-4" /> {error}
                    </div>
                  )}

                  <div className="w-full space-y-4">
                    <div className="flex items-center gap-2 mb-1">
                      <div className="bg-blue-600 p-1.5 rounded-lg shadow-md shadow-blue-100">
                        <Brain className="w-4 h-4 text-white" />
                      </div>
                      <div>
                        <h4 className="text-[11px] font-black text-gray-900 uppercase tracking-wider">Hướng dẫn cách tạo đề</h4>
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                      <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm hover:shadow-md transition-all group">
                        <div className="flex items-center gap-2 mb-2">
                          <div className="bg-amber-50 p-1.5 rounded-lg text-amber-600 font-black text-[9px] group-hover:bg-amber-600 group-hover:text-white transition-colors tracking-tighter">01</div>
                          <p className="text-[10px] font-black text-gray-900 uppercase tracking-tight">Kế hoạch môn học</p>
                        </div>
                        <p className="text-[9px] text-gray-500 leading-relaxed font-medium">Tải kế hoạch môn học để đảm bảo chủ đề, tên bài học tạo ma trận đúng.</p>
                      </div>
                      
                      <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm hover:shadow-md transition-all group">
                        <div className="flex items-center gap-2 mb-2">
                          <div className="bg-blue-50 p-1.5 rounded-lg text-blue-600 font-black text-[9px] group-hover:bg-blue-600 group-hover:text-white transition-colors tracking-tighter">02</div>
                          <p className="text-[10px] font-black text-gray-900 uppercase tracking-tight">Sách giáo khoa PDF</p>
                        </div>
                        <p className="text-[9px] text-gray-500 leading-relaxed font-medium">Tải lên file PDF sách giáo khoa để AI bám sát nội dung kiến thức.</p>
                      </div>
                      
                      <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm hover:shadow-md transition-all group">
                        <div className="flex items-center gap-2 mb-2">
                          <div className="bg-emerald-50 p-1.5 rounded-lg text-emerald-600 font-black text-[9px] group-hover:bg-emerald-600 group-hover:text-white transition-colors tracking-tighter">03</div>
                          <p className="text-[10px] font-black text-gray-900 uppercase tracking-tight">Chương trình 2018</p>
                        </div>
                        <p className="text-[9px] text-gray-500 leading-relaxed font-medium">Tải lên file PDF chương trình GDPT 2018 để đảm bảo yêu cầu cần đạt.</p>
                      </div>

                      <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm hover:shadow-md transition-all group">
                        <div className="flex items-center gap-2 mb-2">
                          <div className="bg-purple-50 p-1.5 rounded-lg text-purple-600 font-black text-[9px] group-hover:bg-purple-600 group-hover:text-white transition-colors tracking-tighter">04</div>
                          <p className="text-[10px] font-black text-gray-900 uppercase tracking-tight">Tùy chỉnh ma trận</p>
                        </div>
                        <p className="text-[9px] text-gray-500 leading-relaxed font-medium">Nếu cấu trúc khác cấu trúc 1 thì vào cấu trúc 2 tùy chỉnh ma trận theo mong muốn.</p>
                      </div>

                      <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm hover:shadow-md transition-all group">
                        <div className="flex items-center gap-2 mb-2">
                          <div className="bg-blue-600 p-1.5 rounded-lg text-white font-black text-[9px] tracking-tighter">05</div>
                          <p className="text-[10px] font-black text-gray-900 uppercase tracking-tight">Bắt đầu tạo đề</p>
                        </div>
                        <p className="text-[9px] text-gray-500 leading-relaxed font-medium">Bấm vào nút <span className="text-blue-600 font-bold">Bắt đầu tạo đề</span> để AI thực hiện quy trình tạo ma trận và đề thi.</p>
                      </div>
                    </div>

                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'analyze' && (
            <motion.div 
              key="analyze"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              className="bg-white rounded-3xl shadow-xl p-8 max-w-5xl mx-auto"
            >
              <div className="flex items-center justify-between mb-8">
                <h2 className="text-2xl font-bold text-blue-900 flex items-center gap-2">
                  <BarChart3 className="w-6 h-6" /> Thống kê & Đánh giá kết quả
                </h2>
                <button onClick={() => setActiveTab('dashboard')} className="text-gray-400 hover:text-gray-600">
                  Quay lại
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
                <div className="bg-emerald-50 p-6 rounded-2xl border border-emerald-100">
                  <p className="text-emerald-600 text-sm font-bold uppercase mb-1">Tỷ lệ đạt</p>
                  <p className="text-3xl font-bold text-emerald-900">85%</p>
                </div>
                <div className="bg-blue-50 p-6 rounded-2xl border border-blue-100">
                  <p className="text-blue-600 text-sm font-bold uppercase mb-1">Điểm TB</p>
                  <p className="text-3xl font-bold text-blue-900">7.2</p>
                </div>
                <div className="bg-amber-50 p-6 rounded-2xl border border-amber-100">
                  <p className="text-amber-600 text-sm font-bold uppercase mb-1">Khá/Giỏi</p>
                  <p className="text-3xl font-bold text-amber-900">62%</p>
                </div>
                <div className="bg-red-50 p-6 rounded-2xl border border-red-100">
                  <p className="text-red-600 text-sm font-bold uppercase mb-1">Dưới TB</p>
                  <p className="text-3xl font-bold text-red-900">15%</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="bg-gray-50 p-8 rounded-3xl border border-gray-100">
                  <h3 className="font-bold text-gray-800 mb-6 flex items-center gap-2">
                    <PieChart className="w-5 h-5 text-blue-500" /> Phân bố xếp loại
                  </h3>
                  <div className="space-y-4">
                    {[
                      { label: 'Giỏi (9-10)', value: 25, color: 'bg-emerald-500' },
                      { label: 'Khá (7-8)', value: 37, color: 'bg-blue-500' },
                      { label: 'Trung bình (5-6)', value: 23, color: 'bg-amber-500' },
                      { label: 'Yếu (<5)', value: 15, color: 'bg-red-500' },
                    ].map((item, i) => (
                      <div key={i} className="space-y-1">
                        <div className="flex justify-between text-sm font-medium">
                          <span>{item.label}</span>
                          <span>{item.value}%</span>
                        </div>
                        <div className="w-full bg-gray-200 rounded-full h-2">
                          <div className={cn("h-2 rounded-full", item.color)} style={{ width: `${item.value}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-gray-50 p-8 rounded-3xl border border-gray-100">
                  <h3 className="font-bold text-gray-800 mb-6 flex items-center gap-2">
                    <Brain className="w-5 h-5 text-blue-500" /> Phân tích độ khó
                  </h3>
                  <div className="space-y-4">
                    <p className="text-sm text-gray-600 italic mb-4">
                      Dựa trên kết quả làm bài của học sinh, AI nhận thấy các phần sau cần lưu ý:
                    </p>
                    <div className="p-4 bg-white rounded-xl border border-gray-200 space-y-3">
                      <div className="flex items-start gap-3">
                        <div className="bg-red-100 p-1 rounded-md mt-0.5">
                          <AlertCircle className="w-4 h-4 text-red-500" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-gray-800">Phần Nối cột (Câu 6)</p>
                          <p className="text-xs text-gray-500">Tỷ lệ sai cao nhất (42%). Học sinh hay nhầm lẫn giữa thiết bị nhập và xuất.</p>
                        </div>
                      </div>
                      <div className="flex items-start gap-3">
                        <div className="bg-amber-100 p-1 rounded-md mt-0.5">
                          <AlertCircle className="w-4 h-4 text-amber-500" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-gray-800">Phần Tự luận (Câu 8)</p>
                          <p className="text-xs text-gray-500">Nhiều học sinh chưa trình bày đủ các bước giải quyết vấn đề.</p>
                        </div>
                      </div>
                    </div>
                    <button 
                      onClick={() => generateAIExam(true)}
                      disabled={loading}
                      className="w-full py-3 rounded-xl bg-blue-600 text-white font-bold text-sm hover:bg-blue-700 transition-all mt-4 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      {loading ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          Đang tạo đề ôn tập...
                        </>
                      ) : (
                        "Tạo đề ôn tập bổ sung"
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div className="mt-8 p-6 bg-blue-900 text-white rounded-3xl flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="bg-white/20 p-3 rounded-2xl">
                    <FileSpreadsheet className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="font-bold">Xuất báo cáo chi tiết</p>
                    <p className="text-sm text-blue-200">Tải file Excel thống kê kết quả của cả lớp</p>
                  </div>
                </div>
                <button className="px-6 py-3 bg-white text-blue-900 font-bold rounded-xl hover:bg-blue-50 transition-all">
                  Tải xuống ngay
                </button>
              </div>
            </motion.div>
          )}

          {activeTab === 'preview' && examData && (
            <motion.div 
              key="preview"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="max-w-5xl mx-auto space-y-8"
            >
              <div className="flex items-center justify-between bg-white p-4 rounded-2xl shadow-md sticky top-24 z-40 no-print">
                <div className="flex gap-2">
                  <button 
                    onClick={() => setActiveTab('generate')}
                    className="px-4 py-2 rounded-xl bg-gray-100 text-gray-600 font-bold hover:bg-gray-200 transition-all text-sm"
                  >
                    Chỉnh sửa cấu hình
                  </button>
                  <button 
                    onClick={() => setIsEditing(!isEditing)}
                    className={cn(
                      "flex items-center gap-2 px-4 py-2 rounded-xl font-bold transition-all text-sm",
                      isEditing ? "bg-amber-100 text-amber-700 border border-amber-200" : "bg-blue-50 text-blue-600 hover:bg-blue-100"
                    )}
                  >
                    <Edit3 className="w-4 h-4" /> {isEditing ? "Xong (Lưu tạm)" : "Chỉnh sửa nội dung"}
                  </button>
                  <button 
                    onClick={() => {
                      setShowAnswerKey(!showAnswerKey);
                      if (showMatrixView) setShowMatrixView(false);
                    }}
                    className={cn(
                      "flex items-center gap-2 px-4 py-2 rounded-xl font-bold transition-all text-sm",
                      showAnswerKey ? "bg-emerald-100 text-emerald-700 border border-emerald-200" : "bg-emerald-50 text-emerald-600 hover:bg-emerald-100"
                    )}
                  >
                    <CheckCircle2 className="w-4 h-4" /> {showAnswerKey ? "Xem Đề bài" : "Xem Đáp án"}
                  </button>
                  <button 
                    onClick={() => {
                      setShowMatrixView(!showMatrixView);
                      if (showAnswerKey) setShowAnswerKey(false);
                    }}
                    className={cn(
                      "flex items-center gap-2 px-4 py-2 rounded-xl font-bold transition-all text-sm",
                      showMatrixView ? "bg-purple-100 text-purple-700 border border-purple-200" : "bg-purple-50 text-purple-600 hover:bg-purple-100"
                    )}
                  >
                    <BarChart3 className="w-4 h-4" /> {showMatrixView ? "Xem Đề bài" : "Xem Ma trận"}
                  </button>
                  {showAnswerKey && (
                    <button 
                      onClick={downloadAnswerKey}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-50 text-amber-700 font-bold hover:bg-amber-100 transition-all text-sm border border-amber-200"
                    >
                      <Upload className="w-4 h-4 rotate-180" /> Tải Đáp án (.txt)
                    </button>
                  )}
                </div>
                <div className="flex gap-3">
                  <button 
                    onClick={saveToGoogleSheets}
                    className="flex items-center gap-2 px-6 py-2 rounded-xl bg-emerald-600 text-white font-bold hover:bg-emerald-700 shadow-md transition-all text-sm"
                  >
                    <FileSpreadsheet className="w-4 h-4" /> Lưu Google Sheets
                  </button>
                  <button 
                    onClick={downloadWord}
                    className="flex items-center gap-2 px-6 py-2 rounded-xl bg-blue-50 text-blue-700 font-bold hover:bg-blue-100 shadow-md transition-all text-sm border border-blue-200"
                  >
                    <FileDown className="w-4 h-4" /> Tải file Word
                  </button>
                  <button 
                    onClick={() => window.print()}
                    className="flex items-center gap-2 px-6 py-2 rounded-xl bg-blue-600 text-white font-bold hover:bg-blue-700 shadow-md transition-all text-sm"
                  >
                    <Printer className="w-4 h-4" /> Xuất PDF / In đề
                  </button>
                </div>
              </div>

              <div className="bg-white shadow-2xl rounded-sm p-12 min-h-[1000px] border border-gray-200 print:shadow-none print:border-none font-serif text-black" id="exam-paper">
                {showMatrixView ? (
                  <div className="space-y-8">
                    <div className="text-center mb-8 space-y-1">
                      <p className="uppercase font-bold">UBND XÃ: {examData.header.ubnd || "...................."}</p>
                      <p className="uppercase font-bold">TRƯỜNG: {examData.header.school || "...................."}</p>
                      <h2 className="text-xl font-bold uppercase mt-4">MA TRẬN ĐỀ KIỂM TRA {period.toUpperCase()} - NĂM HỌC: 2025-2026</h2>
                      <p className="font-bold uppercase">MÔN {subject.toUpperCase()} LỚP {grade}</p>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse border border-black text-[11px]">
                        <thead>
                          <tr>
                            <th rowSpan={3} className="border border-black p-1 w-8">STT</th>
                            <th rowSpan={3} className="border border-black p-1 w-24">Chủ đề</th>
                            <th rowSpan={3} className="border border-black p-1 w-32">Nội dung/Đơn vị kiến thức</th>
                            <th rowSpan={3} className="border border-black p-1">Yêu cầu cần đạt</th>
                            <th rowSpan={3} className="border border-black p-1 w-10">Số tiết</th>
                            <th rowSpan={3} className="border border-black p-1 w-10">Tỉ lệ</th>
                            <th colSpan={12} className="border border-black p-1">Trắc nghiệm</th>
                            <th colSpan={3} rowSpan={2} className="border border-black p-1">Tự luận</th>
                            <th rowSpan={3} className="border border-black p-1 w-10">Tổng số câu</th>
                            <th rowSpan={3} className="border border-black p-1 w-10">Tổng điểm</th>
                            <th rowSpan={3} className="border border-black p-1 w-10">Tỷ lệ %</th>
                          </tr>
                          <tr>
                            <th colSpan={3} className="border border-black p-1">Nhiều lựa chọn</th>
                            <th colSpan={3} className="border border-black p-1">Đúng sai</th>
                            <th colSpan={3} className="border border-black p-1">Nối cột</th>
                            <th colSpan={3} className="border border-black p-1">Điền khuyết</th>
                          </tr>
                          <tr>
                            <th className="border border-black p-1 w-6">NB</th>
                            <th className="border border-black p-1 w-6">TH</th>
                            <th className="border border-black p-1 w-6">VD</th>
                            <th className="border border-black p-1 w-6">NB</th>
                            <th className="border border-black p-1 w-6">TH</th>
                            <th className="border border-black p-1 w-6">VD</th>
                            <th className="border border-black p-1 w-6">NB</th>
                            <th className="border border-black p-1 w-6">TH</th>
                            <th className="border border-black p-1 w-6">VD</th>
                            <th className="border border-black p-1 w-6">NB</th>
                            <th className="border border-black p-1 w-6">TH</th>
                            <th className="border border-black p-1 w-6">VD</th>
                            <th className="border border-black p-1 w-6">NB</th>
                            <th className="border border-black p-1 w-6">TH</th>
                            <th className="border border-black p-1 w-6">VD</th>
                          </tr>
                        </thead>
                        <tbody>
                          {examData.matrix.map((row, idx) => (
                            <tr key={idx}>
                              <td className="border border-black p-1 text-center">{row.stt}</td>
                              <td className="border border-black p-1">{row.topic}</td>
                              <td className="border border-black p-1">{row.content}</td>
                              <td className="border border-black p-1">{row.learningOutcome}</td>
                              <td className="border border-black p-1 text-center">{row.lessons || ""}</td>
                              <td className="border border-black p-1 text-center">{row.ratio || ""}</td>
                              <td className="border border-black p-1 text-center">{row.mc.nb || ""}</td>
                              <td className="border border-black p-1 text-center">{row.mc.th || ""}</td>
                              <td className="border border-black p-1 text-center">{row.mc.vd || ""}</td>
                              <td className="border border-black p-1 text-center">{row.tf.nb || ""}</td>
                              <td className="border border-black p-1 text-center">{row.tf.th || ""}</td>
                              <td className="border border-black p-1 text-center">{row.tf.vd || ""}</td>
                              <td className="border border-black p-1 text-center">{row.match.nb || ""}</td>
                              <td className="border border-black p-1 text-center">{row.match.th || ""}</td>
                              <td className="border border-black p-1 text-center">{row.match.vd || ""}</td>
                              <td className="border border-black p-1 text-center">{row.fill.nb || ""}</td>
                              <td className="border border-black p-1 text-center">{row.fill.th || ""}</td>
                              <td className="border border-black p-1 text-center">{row.fill.vd || ""}</td>
                              <td className="border border-black p-1 text-center">{row.essay.nb || ""}</td>
                              <td className="border border-black p-1 text-center">{row.essay.th || ""}</td>
                              <td className="border border-black p-1 text-center">{row.essay.vd || ""}</td>
                              <td className="border border-black p-1 text-center font-bold">{row.totalQuestions}</td>
                              <td className="border border-black p-1 text-center font-bold">{row.totalPoints}</td>
                              <td className="border border-black p-1 text-center font-bold">{row.percentage}%</td>
                            </tr>
                          ))}
                          <tr className="font-bold bg-gray-50">
                            <td colSpan={6} className="border border-black p-1 text-center">Tổng</td>
                            <td className="border border-black p-1 text-center">{examData.matrix.reduce((sum, r) => sum + r.mc.nb, 0) || ""}</td>
                            <td className="border border-black p-1 text-center">{examData.matrix.reduce((sum, r) => sum + r.mc.th, 0) || ""}</td>
                            <td className="border border-black p-1 text-center">{examData.matrix.reduce((sum, r) => sum + r.mc.vd, 0) || ""}</td>
                            <td className="border border-black p-1 text-center">{examData.matrix.reduce((sum, r) => sum + r.tf.nb, 0) || ""}</td>
                            <td className="border border-black p-1 text-center">{examData.matrix.reduce((sum, r) => sum + r.tf.th, 0) || ""}</td>
                            <td className="border border-black p-1 text-center">{examData.matrix.reduce((sum, r) => sum + r.tf.vd, 0) || ""}</td>
                            <td className="border border-black p-1 text-center">{examData.matrix.reduce((sum, r) => sum + r.match.nb, 0) || ""}</td>
                            <td className="border border-black p-1 text-center">{examData.matrix.reduce((sum, r) => sum + r.match.th, 0) || ""}</td>
                            <td className="border border-black p-1 text-center">{examData.matrix.reduce((sum, r) => sum + r.match.vd, 0) || ""}</td>
                            <td className="border border-black p-1 text-center">{examData.matrix.reduce((sum, r) => sum + r.fill.nb, 0) || ""}</td>
                            <td className="border border-black p-1 text-center">{examData.matrix.reduce((sum, r) => sum + r.fill.th, 0) || ""}</td>
                            <td className="border border-black p-1 text-center">{examData.matrix.reduce((sum, r) => sum + r.fill.vd, 0) || ""}</td>
                            <td className="border border-black p-1 text-center">{examData.matrix.reduce((sum, r) => sum + r.essay.nb, 0) || ""}</td>
                            <td className="border border-black p-1 text-center">{examData.matrix.reduce((sum, r) => sum + r.essay.th, 0) || ""}</td>
                            <td className="border border-black p-1 text-center">{examData.matrix.reduce((sum, r) => sum + r.essay.vd, 0) || ""}</td>
                            <td className="border border-black p-1 text-center">{examData.matrix.reduce((sum, r) => sum + r.totalQuestions, 0)}</td>
                            <td className="border border-black p-1 text-center">{examData.matrix.reduce((sum, r) => sum + r.totalPoints, 0).toFixed(1)}</td>
                            <td className="border border-black p-1 text-center">100%</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : showAnswerKey ? (
                  <div className="space-y-8">
                    <div className="text-center mb-8 space-y-2">
                      <h2 className="text-xl font-bold uppercase">HƯỚNG DẪN CHẤM VÀ ĐÁP ÁN</h2>
                      <p className="font-bold uppercase">MÔN: {subject.replace(/^MÔN:\s*/i, '').replace(/\s*-\s*LỚP\s*\d+$/i, '').toUpperCase()} - LỚP {grade}</p>
                      <p className="font-bold uppercase">{period.toUpperCase()}</p>
                    </div>

                    <table className="w-full border-collapse border border-black">
                      <thead>
                        <tr className="bg-gray-100">
                          <th className="border border-black p-2 w-20">Câu</th>
                          <th className="border border-black p-2">Đáp án / Hướng dẫn chấm</th>
                          <th className="border border-black p-2 w-24">Điểm</th>
                        </tr>
                      </thead>
                      <tbody>
                        {examData.sections.flatMap((s, sIdx) => s.questions.map((q, qIdx) => ({ ...q, sIdx, qIdx }))).map((q, idx) => (
                          <tr key={idx}>
                            <td className="border border-black p-2 text-center font-bold">{q.id}</td>
                            <td className="border border-black p-2">
                              <div 
                                className={cn(isEditing && "bg-amber-50 outline-dashed outline-1 outline-amber-300 p-1")}
                                contentEditable={isEditing}
                                suppressContentEditableWarning={true}
                                onBlur={(e) => updateExamData(q.sIdx, q.qIdx, 'answer', e.currentTarget.textContent)}
                              >
                                {q.type === 'mc' && q.subQuestions ? (
                                  <div className="space-y-1">
                                    {q.subQuestions.map((sub, sIdx) => (
                                      <p key={sIdx}>
                                        <span className="font-medium">{sub.label.replace(/\.$/, '')}.</span>{" "}{sub.answer || "(Trống)"}
                                      </p>
                                    ))}
                                  </div>
                                ) : (
                                  <p>{q.answer || (q.type === 'essay' || q.type === 'practice' ? "Hướng dẫn chấm chi tiết..." : "(Chưa có đáp án)")}</p>
                                )}
                              </div>
                            </td>
                            <td className="border border-black p-2 text-center">
                              <span
                                className={cn(isEditing && "bg-amber-50 outline-dashed outline-1 outline-amber-300 p-1")}
                                contentEditable={isEditing}
                                suppressContentEditableWarning={true}
                                onBlur={(e) => updateExamData(q.sIdx, q.qIdx, 'points', Number(e.currentTarget.textContent))}
                              >
                                {q.points}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    
                    <div className="mt-8 italic text-sm">
                      * Lưu ý: Đối với các câu hỏi tự luận hoặc thực hành, giáo viên linh hoạt chấm điểm dựa trên mức độ hoàn thành của học sinh.
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Header Section */}
                <div className="grid grid-cols-2 mb-8">
                  <div className="text-center space-y-1">
                    <p className="uppercase text-sm">ỦY BAN NHÂN DÂN XÃ ....................</p>
                    <p className="uppercase font-bold text-sm">TRƯỜNG: ...........................................</p>
                    <div className="w-32 h-[1px] bg-black mx-auto mt-2" />
                  </div>
                  <div className="text-center space-y-1 flex flex-col justify-center">
                    {/* Motto removed as requested */}
                  </div>
                </div>

                <div className="text-center mb-8 space-y-2">
                  <h2 
                    className={cn("text-xl font-bold uppercase", isEditing && "bg-amber-50 outline-dashed outline-1 outline-amber-300 p-1")}
                    contentEditable={isEditing}
                    suppressContentEditableWarning={true}
                  >
                    {examData.header.title}
                  </h2>
                  <p 
                    className={cn("font-bold uppercase", isEditing && "bg-amber-50 outline-dashed outline-1 outline-amber-300 p-1")}
                    contentEditable={isEditing}
                    suppressContentEditableWarning={true}
                    onBlur={(e) => updateExamData(-1, -1, 'subject', e.currentTarget.textContent)}
                  >
                    MÔN: {examData.header.subject.replace(/^MÔN:\s*/i, '').replace(/\s*-\s*LỚP\s*\d+$/i, '')} - LỚP {grade}
                  </p>
                  <p 
                    className={cn("font-bold", isEditing && "bg-amber-50 outline-dashed outline-1 outline-amber-300 p-1")}
                    contentEditable={isEditing}
                    suppressContentEditableWarning={true}
                    onBlur={(e) => updateExamData(-1, -1, 'year', e.currentTarget.textContent)}
                  >
                    NĂM HỌC: {examData.header.year.replace(/^NĂM HỌC:\s*/i, '')}
                  </p>
                  <p 
                    className={cn("italic", isEditing && "bg-amber-50 outline-dashed outline-1 outline-amber-300 p-1")}
                    contentEditable={isEditing}
                    suppressContentEditableWarning={true}
                    onBlur={(e) => updateExamData(-1, -1, 'time', e.currentTarget.textContent)}
                  >
                    Thời gian làm bài: {examData.header.time.replace(/^Thời gian:\s*/i, '')} (không kể thời gian giao đề)
                  </p>
                </div>

                <div className="mb-8 space-y-4">
                  <div className="flex justify-between">
                    <p className="font-bold">Họ và tên học sinh: .........................................................................</p>
                    <p className="font-bold">Lớp: ...................</p>
                  </div>

                  {/* Grading Table */}
                  <table className="w-full border-collapse border border-black mb-8">
                    <thead>
                      <tr>
                        <th className="border border-black p-2 text-center font-bold w-1/3" colSpan={2}>Phần ghi điểm</th>
                        <th className="border border-black p-2 text-center font-bold w-2/3" rowSpan={2}>Nhận xét của giáo viên</th>
                      </tr>
                      <tr>
                        <th className="border border-black p-2 text-center font-bold w-1/6">Bằng số</th>
                        <th className="border border-black p-2 text-center font-bold w-1/6">Bằng chữ</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="border border-black h-24"></td>
                        <td className="border border-black h-24"></td>
                        <td className="border border-black h-24"></td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Questions Section */}
                <div className="space-y-8">
                  {examData.sections.map((section, sIdx) => (
                    <React.Fragment key={sIdx}>
                      <h3 
                        className={cn("font-bold text-lg uppercase mt-6 mb-4", isEditing && "bg-amber-50 outline-dashed outline-1 outline-amber-300 p-1")}
                        contentEditable={isEditing}
                        suppressContentEditableWarning={true}
                        onBlur={(e) => {
                          const newData = JSON.parse(JSON.stringify(examData));
                          newData.sections[sIdx].title = e.currentTarget.textContent;
                          setExamData(newData);
                        }}
                      >
                        {section.title}
                      </h3>
                          {section.questions.map((q, qIdx) => (
                            <div key={qIdx} className="space-y-4">
                              <div className="space-y-2">
                                <p className="text-justify leading-relaxed">
                                  <span className="font-bold">Câu {q.id}</span> <span className="italic">({q.points} điểm)</span>:{" "}
                                  <span 
                                    className={cn(isEditing && "bg-amber-50 outline-dashed outline-1 outline-amber-300 p-1 ml-1")}
                                    contentEditable={isEditing}
                                    suppressContentEditableWarning={true}
                                    onBlur={(e) => updateExamData(sIdx, qIdx, 'content', e.currentTarget.textContent)}
                                  >
                                    {q.type === 'fill' ? "Em hãy chọn từ thích hợp để điền vào chỗ trống:" : q.content.replace(/^[:\s]+/, '')}
                                  </span>
                                </p>
                                
                                {/* Sub-questions for MC and TF type */}
                                {(q.type === 'mc' || q.type === 'tf') && q.subQuestions && (
                                  <div className="space-y-4 pl-4">
                                    {q.subQuestions.map((sub, subIdx) => (
                                      <div key={subIdx} className="space-y-2">
                                        <p className="text-justify leading-relaxed">
                                          {sub.label.replace(/\.$/, '')}.{" "}
                                          <span 
                                            className={cn(isEditing && "bg-amber-50 outline-dashed outline-1 outline-amber-300 p-1 ml-1")}
                                            contentEditable={isEditing}
                                            suppressContentEditableWarning={true}
                                            onBlur={(e) => updateExamData(sIdx, qIdx, 'subContent', e.currentTarget.textContent, subIdx)}
                                          >
                                            {sub.content}
                                          </span>
                                        </p>
                                        {sub.options && (
                                          <div className="grid grid-cols-1 gap-1 exam-option">
                                            {sub.options.map((opt, optIdx) => (
                                              <p 
                                                key={optIdx}
                                                className={cn(isEditing && "bg-amber-50 outline-dashed outline-1 outline-amber-300 p-1")}
                                                contentEditable={isEditing}
                                                suppressContentEditableWarning={true}
                                                onBlur={(e) => updateExamData(sIdx, qIdx, 'subOption', e.currentTarget.textContent, subIdx, optIdx)}
                                              >
                                                {opt}
                                              </p>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                )}
    
                                {/* Standard options for other types if no sub-questions */}
                                {q.type !== 'mc' && q.options && (
                                  <div className="mt-2">
                                    {q.type === 'match' ? (
                                      <div className="grid grid-cols-2 gap-8 pl-4">
                                        <div className="space-y-2">
                                          <p className="font-bold underline mb-2">Cột A</p>
                                          {q.options.filter(opt => /^\d+\./.test(opt)).map((opt, optIdx) => (
                                            <p 
                                              key={optIdx}
                                              className={cn(isEditing && "bg-amber-50 outline-dashed outline-1 outline-amber-300 p-1")}
                                              contentEditable={isEditing}
                                              suppressContentEditableWarning={true}
                                              onBlur={(e) => updateExamData(sIdx, qIdx, 'option', e.currentTarget.textContent, undefined, q.options!.indexOf(opt))}
                                            >
                                              {opt}
                                            </p>
                                          ))}
                                        </div>
                                        <div className="space-y-2">
                                          <p className="font-bold underline mb-2">Cột B</p>
                                          {q.options.filter(opt => /^[a-z]\./.test(opt)).map((opt, optIdx) => (
                                            <p 
                                              key={optIdx}
                                              className={cn(isEditing && "bg-amber-50 outline-dashed outline-1 outline-amber-300 p-1")}
                                              contentEditable={isEditing}
                                              suppressContentEditableWarning={true}
                                              onBlur={(e) => updateExamData(sIdx, qIdx, 'option', e.currentTarget.textContent, undefined, q.options!.indexOf(opt))}
                                            >
                                              {opt}
                                            </p>
                                          ))}
                                        </div>
                                      </div>
                                    ) : q.type === 'fill' ? (
                                      <div className="pl-4 space-y-4">
                                        <div className="border border-dashed border-gray-400 p-2 rounded-md inline-block italic">
                                          Từ gợi ý: 
                                          <span 
                                            className={cn(isEditing && "bg-amber-50 outline-dashed outline-1 outline-amber-300 p-1 ml-1")}
                                            contentEditable={isEditing}
                                            suppressContentEditableWarning={true}
                                            onBlur={(e) => updateExamData(sIdx, qIdx, 'options', e.currentTarget.textContent?.split(',').map(s => s.trim()))}
                                          >
                                            {q.options.join(', ')}
                                          </span>
                                        </div>
                                        <p 
                                          className={cn("leading-loose text-justify", isEditing && "bg-amber-50 outline-dashed outline-1 outline-amber-300 p-1")}
                                          contentEditable={isEditing}
                                          suppressContentEditableWarning={true}
                                          onBlur={(e) => updateExamData(sIdx, qIdx, 'content', e.currentTarget.textContent)}
                                        >
                                          {q.content}
                                        </p>
                                      </div>
                                    ) : (
                                      <div className="grid grid-cols-1 gap-2 exam-option pl-8">
                                        {q.options.map((opt, optIdx) => (
                                          <p 
                                            key={optIdx}
                                            className={cn(isEditing && "bg-amber-50 outline-dashed outline-1 outline-amber-300 p-1")}
                                            contentEditable={isEditing}
                                            suppressContentEditableWarning={true}
                                            onBlur={(e) => updateExamData(sIdx, qIdx, 'option', e.currentTarget.textContent, undefined, optIdx)}
                                          >
                                            {opt}
                                          </p>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}
    
                                {(q.type === 'essay' || q.type === 'practice') && (
                                  <div className={cn("mt-4 h-32 border border-gray-200 rounded-sm", isEditing && "bg-amber-50")} />
                                )}
                              </div>
                            </div>
                          ))}
                        </React.Fragment>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </motion.div>
          )}
          {activeTab === 'settings' && (
            <Settings />
          )}
        </AnimatePresence>
      </main>

      <Footer />
    </div>
  );
}

// --- Sub-components ---

const DashboardButton = ({ icon, title, desc, color, onClick }: { icon: React.ReactNode, title: string, desc: string, color: string, onClick: () => void }) => (
  <button 
    onClick={onClick}
    className="bg-white rounded-3xl p-8 shadow-xl hover:shadow-2xl transition-all group border border-gray-100 flex flex-col items-center text-center space-y-4 hover:-translate-y-2"
  >
    <div className={cn("w-20 h-20 rounded-2xl flex items-center justify-center text-white shadow-lg transition-transform group-hover:scale-110", color)}>
      {icon}
    </div>
    <div>
      <h3 className="text-xl font-bold text-gray-800">{title}</h3>
      <p className="text-gray-500 text-sm">{desc}</p>
    </div>
  </button>
);

const MatrixInput = ({ label, value, onChange, disabled }: { label: string, value: number, onChange: (v: number) => void, disabled?: boolean }) => (
  <div className="space-y-1">
    <label className="text-[10px] font-bold text-blue-400 uppercase">{label}</label>
    <input 
      type="number" 
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      disabled={disabled}
      className="w-full p-2 rounded-lg border border-blue-100 outline-none focus:ring-2 focus:ring-blue-400 disabled:bg-gray-100 disabled:text-gray-400"
    />
  </div>
);
