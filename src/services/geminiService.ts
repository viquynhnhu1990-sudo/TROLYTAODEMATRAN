import { GoogleGenAI, Type } from "@google/genai";

export const generateExamPrompt = (config: any, context: string, isReview: boolean = false) => {
  const { grade, subject, period, examTitle, schoolYear, duration, structure, matrix, bookSet, matrixRows, sgkCatalog } = config;
  
  const sgkContext = sgkCatalog 
    ? `DANH MỤC CHỦ ĐỀ & BÀI HỌC SGK (BẮT BUỘC SỬ DỤNG ĐỂ ÁNH XẠ):
       ${sgkCatalog}`
    : "";

  const reviewInstruction = isReview 
    ? `
      YÊU CẦU ĐẶC BIỆT (ĐỀ ÔN TẬP BỔ SUNG):
      - Dựa trên phân tích kết quả, học sinh đang yếu ở phần "Nối cột" và "Tự luận".
      - Hãy tập trung tạo các câu hỏi chất lượng cao, giải thích kỹ hoặc có tình huống thực tế cho 2 phần này.
      - Các câu hỏi khác vẫn đảm bảo cấu trúc nhưng ưu tiên độ phủ kiến thức rộng để học sinh ôn tập lại.
    `
    : "";

  let structurePrompt = "";
  if (structure === "1") {
    const defaultCounts = grade === '3' 
      ? { mc: 4, tf: 1, match: 2, fill: 1, essay: 3, practice: 1 }
      : grade === '4'
      ? { mc: 6, tf: 1, match: 1, fill: 1, essay: 2, practice: 1 }
      : { mc: 4, tf: 1, match: 1, fill: 1, essay: 3, practice: 1 };

    structurePrompt = `
      Cấu trúc 1 (Mặc định):
      - Bộ sách: ${bookSet}
      - 40% Nhận biết, 40% Thông hiểu, 20% Vận dụng.
      - Lớp ${grade}: Tổng 10 điểm.
      - Phân bổ: ${grade === '3' ? '60% TN (6đ), 40% TL (4đ)' : grade === '4' ? '60% TN (6đ), 40% TL (4đ)' : '50% TN (5đ), 50% TL (5đ)'}.
      - Số lượng câu hỏi yêu cầu (BẮT BUỘC):
        + Trắc nghiệm Nhiều lựa chọn (mc): ${defaultCounts.mc} câu.
        + Trắc nghiệm Đúng/Sai (tf): ${defaultCounts.tf} câu.
        + Trắc nghiệm Nối cột (match): ${defaultCounts.match} câu.
        + Trắc nghiệm Điền khuyết (fill): ${defaultCounts.fill} câu.
        + Tự luận (essay): ${defaultCounts.essay} câu.
        + Thực hành (practice): ${defaultCounts.practice} câu.
      - Thứ tự: Các câu hỏi được đánh số liên tục từ 1 đến hết.
    `;
  } else {
    const matrixDataString = matrixRows && matrixRows.length > 0 
      ? `Dữ liệu ma trận chi tiết từ Google Sheets (STT, Chủ đề, Bài học, Tiết, Tỷ lệ, Điểm, NB, TH, VD, Tổng câu):
         ${JSON.stringify(matrixRows)}`
      : "";

    structurePrompt = `
      Cấu trúc 2 (Ma trận tùy chỉnh):
      - Bộ sách: ${bookSet}
      - Tỉ lệ TN/VD: ${matrix.tnRatio}/${matrix.vdRatio}
      ${matrixDataString}
      - YÊU CẦU BẮT BUỘC về số lượng câu hỏi:
        + Trắc nghiệm Nhiều lựa chọn (mc): ${matrix.mcCount} câu.
        + Trắc nghiệm Đúng/Sai (tf): ${matrix.tfCount} câu.
        + Trắc nghiệm Nối cột (match): ${matrix.matchCount} câu.
        + Trắc nghiệm Điền khuyết (fill): ${matrix.fillCount} câu.
        + Tự luận Nhận biết (essay): ${matrix.essayNB} câu.
        + Tự luận Thông hiểu (essay): ${matrix.essayTH} câu.
        + Tự luận Vận dụng (essay): ${matrix.essayVD} câu.
        + Thực hành (practice): ${matrix.practiceCount} câu.
      - Đánh số câu hỏi liên tục từ 1 đến hết.
      - TỔNG ĐIỂM PHẢI LÀ 10. Hãy điều chỉnh điểm từng câu sao cho hợp lý nhất.
    `;
  }

  const periodRule = period === 'Cuối năm' 
    ? `QUY TẮC PHÂN BỔ NỘI DUNG (BẮT BUỘC):
       - 25% nội dung kiến thức từ Học kì 1 (Tuần 1 đến Tuần 18).
       - 75% nội dung kiến thức từ Học kì 2 (Tuần 19 đến Tuần 35).`
    : "";

  return `
    Bạn là một chuyên gia soạn đề thi môn ${subject} Tiểu học theo bộ sách ${bookSet}. Hãy tạo một đề thi cho Lớp ${grade}, thời điểm ${period}.
    
    ${periodRule}
    
    ${reviewInstruction}
    
    NGUỒN NỘI DUNG QUAN TRỌNG:
    - ${sgkContext || "Sử dụng kiến thức chuẩn trong bộ sách " + bookSet}
    - Nếu có dữ liệu ngữ cảnh sau đây, hãy ƯU TIÊN sử dụng nó để đặt câu hỏi: ${context || ""}
    - LƯU Ý ĐẶC BIỆT: Nếu người dùng gửi kèm File (Ảnh, PDF, Word, Excel) về **Kế hoạch dạy học** hoặc **Danh mục SGK**, hãy đọc kỹ để:
      + Ánh xạ chính xác Chủ đề và Tên bài học.
      + Đảm bảo phân bổ kiến thức đúng theo tiến độ thời gian (Kì 1: Tuần 1-18; Cả năm: Tuần 1-35).
    - YÊU CẦU NGHIÊM NGẶT: Chỉ sử dụng kiến thức có trong tài liệu được cung cấp. Không tự thêm kiến thức bên ngoài nếu có tài liệu ngữ cảnh.
    
    YÊU CẦU BẮT BUỘC VỀ MA TRẬN (RẤT QUAN TRỌNG):
    1. ÁNH XẠ NỘI DUNG (Mapping): Mỗi câu hỏi trong đề phải được gán đúng CHỦ ĐỀ và TÊN BÀI HỌC từ danh mục SGK đã cung cấp. KHÔNG tự tạo tên bài.
    2. YÊU CẦU CẦN ĐẠT: Viết lại ngắn gọn, đúng bản chất kiến thức của bài học, bám sát chương trình môn ${subject} Tiểu học.
    3. PHÂN LOẠI MỨC ĐỘ:
       - Nhận biết (NB): nhận diện, kể tên, chỉ ra.
       - Thông hiểu (TH): giải thích, mô tả, phân biệt.
       - Vận dụng (VD): áp dụng, xử lí tình huống.
       Bắt buộc phân loại dựa trên nội dung câu hỏi, KHÔNG đoán.
    
    Yêu cầu kỹ thuật:
    ${structurePrompt}
    
    QUY TẮC NGHIÊM NGẶT:
    1. Số lượng câu hỏi của mỗi loại PHẢI CHÍNH XÁC như yêu cầu trong Ma trận tùy chỉnh (nếu dùng Cấu trúc 2).
    2. Tổng điểm của tất cả các câu cộng lại PHẢI BẰNG 10.0 ĐIỂM.
    3. ĐIỀU CHỈNH ĐIỂM TỰ LUẬN: Để đảm bảo tổng 10 điểm và đúng số lượng câu, bạn CÓ THỂ cho mỗi câu Tự luận là 0.5đ hoặc 1.0đ tùy ý.
    4. Header (JSON): ubnd (UBND Xã...), school (Trường...), title (${examTitle.toUpperCase()}), subject (${subject.toUpperCase()}), year (${schoolYear}), time (${duration}). KHÔNG thêm tiền tố "MÔN:", "LỚP", "NĂM HỌC:" vào các giá trị này vì hệ thống sẽ tự thêm.
    2. Câu hỏi: "Câu X (Y điểm): [Nội dung câu hỏi]". Chữ "Câu X" viết ĐẬM, "(Y điểm)" viết in nghiêng ngay sau "Câu X", không có dấu hai chấm ngăn cách giữa "Câu X" và "(Y điểm)". Dấu hai chấm nằm sau "(Y điểm)", sau dấu hai chấm PHẢI CÓ 1 dấu cách rồi mới đến nội dung câu hỏi. TUYỆT ĐỐI không viết dính nội dung vào dấu hai chấm.
    3. Nội dung câu hỏi: chữ in thường, đứng sau mức điểm. 
    4. QUAN TRỌNG: Trong trường JSON, trường "content" CHỈ CHỨA nội dung câu hỏi, KHÔNG bao gồm tiền tố "Câu X (Y điểm):".
    5. Cấu trúc câu hỏi Trắc nghiệm nhiều lựa chọn (mc): Mỗi câu PHẢI có 2 ý nhỏ (ý a và ý b). 
       - Lớp 3: Mỗi ý có 3 phương án (A, B, C).
       - Lớp 4-5: Mỗi ý có 4 phương án (A, B, C, D).
       - LƯU Ý QUAN TRỌNG: Độ dài (số lượng tiếng/từ) của các phương án A, B, C (và D) trong cùng một câu hỏi phải GẦN BẰNG NHAU để đảm bảo tính khách quan và thẩm mỹ.
    6. Cấu trúc câu hỏi Trắc nghiệm Đúng/Sai (tf): Mỗi câu PHẢI có 4 ý nhỏ (ý a, b, c, d). Mỗi ý là một phát biểu để học sinh chọn Đúng hoặc Sai.
    7. Phương án A, B, C, D lùi vào 1 tab (1cm).
    7. KHÔNG tạo trắc nghiệm ở mức Vận dụng.
    8. Đánh số câu hỏi liên tục từ 1 đến hết đề thi (Câu 1, Câu 2, Câu 3...). KHÔNG ghi các tiêu đề phần như "I. TRẮC NGHIỆM", "II. TỰ LUẬN", "NHẬN BIẾT", "THÔNG HIỂU", "VẬN DỤNG".
    9. Đối với câu hỏi Nối cột (match): Trường "content" chứa lời dẫn (ví dụ: "Em hãy nối các nhóm lệnh..."). Trường "options" phải chứa danh sách các mục của cả 2 cột. Các mục cột A bắt đầu bằng "1.", "2.", "3."... Các mục cột B bắt đầu bằng "a.", "b.", "c."...
    10. Đối với câu hỏi Điền khuyết (fill): Trường "content" CHỈ CHỨA đoạn văn có các chỗ trống ký hiệu là (1), (2), (3)... KHÔNG bao gồm lời dẫn. Trường "options" chứa danh sách các từ gợi ý để điền vào.
    11. QUAN TRỌNG: Mọi câu hỏi (bao gồm cả các ý nhỏ subQuestions) PHẢI có trường "answer" chứa đáp án đúng hoặc hướng dẫn chấm chi tiết. KHÔNG ĐƯỢC để trống trường "answer".
    12. TẠO MA TRẬN ĐỀ THI: Bạn PHẢI tạo một bảng ma trận (trường "matrix") tổng hợp lại đề thi bạn vừa tạo. Bảng ma trận phải có các cột: STT, Chủ đề, Nội dung kiến thức, Yêu cầu cần đạt, Số tiết, Tỉ lệ, và số lượng câu hỏi phân bổ theo các mức độ (NB, TH, VD) cho từng loại câu hỏi (Trắc nghiệm nhiều lựa chọn, Đúng/Sai, Nối cột, Điền khuyết, Tự luận).
    13. ĐẶC BIỆT CHO CÁC MÔN HỌC KHÁC (NGOÀI TIN HỌC): Câu hỏi Tự luận cuối cùng của đề thi THƯỜNG là câu hỏi ở mức độ Vận dụng (VD) để phân hóa học sinh. Hãy ưu tiên thiết kế câu hỏi cuối cùng theo hướng này.
    14. ĐỊNH DẠNG Ý NHỎ VÀ PHƯƠNG ÁN: Các ý nhỏ (subQuestions) gán nhãn "a", "b", "c", "d" vào trường "label" (KHÔNG bao gồm dấu chấm). Các phương án trắc nghiệm (A, B, C, D) trong mảng "options" PHẢI bao gồm cả nhãn, dấu chấm và 1 dấu cách (Ví dụ: "A. Phương án").
    15. TRƯỜNG "content" CỦA Ý NHỎ: Trường "content" của các ý nhỏ (subQuestions) CHỈ CHỨA nội dung, KHÔNG bao gồm tiền tố "a.", "b."... và KHÔNG bắt đầu bằng dấu chấm hay khoảng trắng thừa.
    
    Phân bổ điểm (Gợi ý):
    - Trắc nghiệm nhiều lựa chọn: 0.25đ cho mỗi ý đúng (tổng 0.5đ/câu).
    - Trắc nghiệm đúng sai: 1đ cho 4 ý.
    - Trắc nghiệm nối cột: 1đ cho 4 ý.
    - Trắc nghiệm điền khuyết: 1đ cho 4 vị trí.
    - Tự luận (Nhận biết, Thông hiểu, Vận dụng): Có thể là 0.5đ hoặc 1.0đ mỗi câu để đảm bảo TỔNG ĐIỂM CẢ ĐỀ LÀ 10.0 VÀ ĐÚNG TỈ LỆ TN/TL.
    - Thực hành: Lớp 3 (1đ), Lớp 4 (2đ), Lớp 5 (2-3đ).
    
    LƯU Ý QUAN TRỌNG: Bạn có toàn quyền điều chỉnh điểm của các câu Tự luận (0.5 hoặc 1.0) để khớp với tổng 10 điểm và tỉ lệ phần trăm yêu cầu.
    
    Hãy trả về dữ liệu dưới dạng JSON có cấu trúc:
    {
      "header": { ... },
      "sections": [ ... ],
      "matrix": [
        {
          "stt": 1,
          "topic": "Chủ đề A",
          "content": "Nội dung 1",
          "learningOutcome": "Học sinh biết...",
          "lessons": 2,
          "ratio": 10,
          "mc": { "nb": 1, "th": 0, "vd": 0 },
          "tf": { "nb": 0, "th": 1, "vd": 0 },
          "match": { "nb": 0, "th": 0, "vd": 0 },
          "fill": { "nb": 0, "th": 0, "vd": 0 },
          "essay": { "nb": 0, "th": 0, "vd": 0 },
          "totalQuestions": 2,
          "totalPoints": 1.5,
          "percentage": 15
        }
      ]
    }
  `;
};

export const examSchema = {
  type: Type.OBJECT,
  properties: {
    header: {
      type: Type.OBJECT,
      properties: {
        ubnd: { type: Type.STRING },
        school: { type: Type.STRING },
        title: { type: Type.STRING },
        subject: { type: Type.STRING },
        year: { type: Type.STRING },
        time: { type: Type.STRING }
      },
      required: ["ubnd", "school", "title", "subject", "year", "time"]
    },
    sections: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.INTEGER },
                points: { type: Type.NUMBER },
                type: { type: Type.STRING, enum: ["mc", "tf", "match", "fill", "essay", "practice"] },
                content: { type: Type.STRING },
                subQuestions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      label: { type: Type.STRING },
                      content: { type: Type.STRING },
                      options: { type: Type.ARRAY, items: { type: Type.STRING } },
                      answer: { type: Type.STRING }
                    },
                    required: ["label", "content", "answer"]
                  }
                },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                answer: { type: Type.STRING }
              },
              required: ["id", "points", "type", "content", "answer"]
            }
          }
        },
        required: ["title", "questions"]
      }
    },
    matrix: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          stt: { type: Type.INTEGER },
          topic: { type: Type.STRING },
          content: { type: Type.STRING },
          learningOutcome: { type: Type.STRING },
          lessons: { type: Type.NUMBER },
          ratio: { type: Type.NUMBER },
          mc: {
            type: Type.OBJECT,
            properties: {
              nb: { type: Type.INTEGER },
              th: { type: Type.INTEGER },
              vd: { type: Type.INTEGER }
            }
          },
          tf: {
            type: Type.OBJECT,
            properties: {
              nb: { type: Type.INTEGER },
              th: { type: Type.INTEGER },
              vd: { type: Type.INTEGER }
            }
          },
          match: {
            type: Type.OBJECT,
            properties: {
              nb: { type: Type.INTEGER },
              th: { type: Type.INTEGER },
              vd: { type: Type.INTEGER }
            }
          },
          fill: {
            type: Type.OBJECT,
            properties: {
              nb: { type: Type.INTEGER },
              th: { type: Type.INTEGER },
              vd: { type: Type.INTEGER }
            }
          },
          essay: {
            type: Type.OBJECT,
            properties: {
              nb: { type: Type.INTEGER },
              th: { type: Type.INTEGER },
              vd: { type: Type.INTEGER }
            }
          },
          totalQuestions: { type: Type.INTEGER },
          totalPoints: { type: Type.NUMBER },
          percentage: { type: Type.NUMBER }
        },
        required: ["stt", "topic", "content", "learningOutcome", "mc", "tf", "match", "fill", "essay", "totalQuestions", "totalPoints", "percentage"]
      }
    }
  },
  required: ["header", "sections", "matrix"]
};
