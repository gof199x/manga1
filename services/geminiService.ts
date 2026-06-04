
import { GoogleGenAI, Type, Schema } from "@google/genai";
import { Character, RelationshipDef, HonorificDef, ProjectSettings, ScriptLine, AnalysisResult } from "../types";
import { getDriveClientId, isDriveConfigured } from './googleDriveService';

const getAiClient = () => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    throw new Error("API Key chưa được cấu hình (process.env.API_KEY is missing).");
  }
  return new GoogleGenAI({ apiKey });
};

// --- ERROR HANDLING HELPER ---
const handleGeminiError = (error: any): string => {
  console.error("Gemini API Error:", error);
  const msg = error.toString().toLowerCase();

  if (msg.includes('400')) return "Lỗi dữ liệu đầu vào (400). Vui lòng kiểm tra lại nội dung hoặc file ảnh.";
  if (msg.includes('401') || msg.includes('api key')) return "Lỗi xác thực API Key (401). Key không hợp lệ hoặc đã hết hạn.";
  if (msg.includes('403')) return "Lỗi quyền truy cập (403). Bạn không có quyền sử dụng model này hoặc khu vực bị chặn.";
  if (msg.includes('404')) return "Không tìm thấy Model (404). Model AI hiện tại không khả dụng.";
  if (msg.includes('429') || msg.includes('resource exhausted')) return "Hệ thống đang quá tải (429). Bạn đã dùng quá hạn mức hoặc gửi quá nhanh. Vui lòng đợi 1 phút rồi thử lại.";
  if (msg.includes('500') || msg.includes('503') || msg.includes('internal')) return "Lỗi máy chủ Google (500/503). Server đang gặp sự cố, vui lòng thử lại sau.";
  if (msg.includes('safety') || msg.includes('blocked')) return "Nội dung bị chặn bởi bộ lọc an toàn (Safety Filter). Văn bản hoặc ảnh có thể chứa nội dung nhạy cảm.";
  if (msg.includes('network') || msg.includes('fetch')) return "Lỗi kết nối mạng. Vui lòng kiểm tra đường truyền internet.";
  
  return `Lỗi không xác định: ${error.message || "Vui lòng thử lại."}`;
};

// --- STREAMING PARSER HELPER ---
// Cố gắng parse JSON từ chuỗi chưa hoàn thiện
const tryParsePartialJsonArray = (text: string): any[] => {
  try {
    // Tìm vị trí đóng ngoặc nhọn cuối cùng (kết thúc của 1 object)
    const lastCloseBrace = text.lastIndexOf('}');
    if (lastCloseBrace === -1) return [];

    // Cắt chuỗi đến object hoàn chỉnh cuối cùng
    let jsonString = text.substring(0, lastCloseBrace + 1);
    
    // Đảm bảo chuỗi bắt đầu bằng [
    const firstOpenBracket = jsonString.indexOf('[');
    if (firstOpenBracket === -1) return [];
    
    // Đóng mảng lại nếu chưa đóng
    if (!jsonString.trim().endsWith(']')) {
        jsonString += ']';
    }

    return JSON.parse(jsonString);
  } catch (e) {
    // Nếu parse lỗi (do cấu trúc chưa hoàn thiện ở giữa), bỏ qua và đợi chunk tiếp theo
    return [];
  }
};

// Translation Schema
const translationSchema: Schema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      id: { type: Type.STRING, description: "The ID of the line." },
      literalTranslation: { type: Type.STRING, description: "Literal translation." },
      polishedTranslation: { type: Type.STRING, description: "The final, highly polished Vietnamese translation." },
    },
    required: ["id", "literalTranslation", "polishedTranslation"],
  },
};

// Polishing Schema
const polishingSchema: Schema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      id: { type: Type.STRING, description: "The ID of the line." },
      polishedTranslation: { type: Type.STRING, description: "The refined/polished Vietnamese translation." },
    },
    required: ["id", "polishedTranslation"],
  },
};

// Analysis Schema
const analysisSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING, description: "Tóm tắt nội dung chính của chương truyện." },
    characters: { type: Type.STRING, description: "Danh sách nhân vật xuất hiện và hành động/vai trò của họ trong chương này." },
    context: { type: Type.STRING, description: "Phân tích bối cảnh, không gian, thời gian và bầu không khí của chương." },
    honorifics: { type: Type.STRING, description: "Phân tích CẶP ĐẠI TỪ NHÂN XƯNG (Ngôi thứ nhất và Ngôi thứ hai) giữa các nhân vật. Định dạng: A gọi B là '...', xưng '...'" },
  },
  required: ["summary", "characters", "context", "honorifics"],
};

export const simpleParseScript = (rawText: string): Omit<ScriptLine, 'id' | 'literalTranslation' | 'polishedTranslation'>[] => {
  const lines = rawText.split(/\r?\n/);
  return lines
    .map((line, index) => {
      const text = line.trim();
      if (!text) return null;
      return {
        stt: index + 1,
        character: "", 
        speakingTo: "", 
        expression: "", 
        originalText: text,
      };
    })
    .filter((l): l is NonNullable<typeof l> => l !== null);
};

// Async Generator for Streaming Translation
export async function* translateScriptBatchStream(
  lines: ScriptLine[],
  characters: Character[],
  relationships: RelationshipDef[],
  honorifics: HonorificDef[],
  settings: ProjectSettings
) {
  try {
    const ai = getAiClient();

    const charList = characters.map(c => c.name).join(', ');
    
    const relList = relationships.length > 0 
        ? relationships.map(r => `- ${r.content}`).join('\n') 
        : "(Không có thông tin)";

    const honorificRules = honorifics.length > 0
        ? honorifics.map(h => {
            const charName = characters.find(c => c.id === h.charId)?.name || 'Unknown';
            const targetName = characters.find(c => c.id === h.targetId)?.name || 'Unknown';
            return `- ${charName}: gọi ${targetName} là "${h.call}", XƯNG bản thân là "${h.self}"`;
        }).join('\n')
        : "(Dựa theo quan hệ nhân vật)";

    const textBasedInput = lines.map(l => {
        const speaker = l.character || "Không rõ";
        const listener = l.speakingTo ? `, đang nói với: ${l.speakingTo}` : "";
        const expression = l.expression ? `, Biểu hiện/dạng thoại: ${l.expression}` : "";
        return `ID: ${l.id} | Nhân vật: ${speaker}${listener}${expression}, câu cần dịch: ${l.originalText}`;
    }).join('\n');

    const prompt = `
        Bạn là một dịch giả chuyên nghiệp, đã có hơn 20 năm kinh nghiệm trong lĩnh vực dịch truyện, và còn là 1 tiểu thuyết gia, nhà nghiên cứu văn học, nhà ngôn ngữ học có kinh nghiệm hơn 20 năm trong nghề, giờ hãy dịch chương truyện sau từ ngôn ngữ gốc sang tiếng Việt. 
        
        LƯU Ý QUAN TRỌNG: Bắt buộc PHẢI giữ nguyên tất cả XƯNG hô, bắt buộc PHẢI tuân thủ các yêu cầu và văn phong và các lưu ý quan trọng.

        =========================================
        XƯNG HÔ GIỮA CÁC NHÂN VẬT (phải tuân theo nghiêm ngặt):
        =========================================
        ${honorificRules}

        =========================================
        THÔNG TIN DỰ ÁN:
        =========================================
        Thể loại: ${settings.genre}
        Văn phong: ${settings.tone}
        BỐI CẢNH: ${settings.context}
        
        MỐI QUAN HỆ GIỮA CÁC NHÂN VẬT:
        ${relList}

        YÊU CẦU ĐẶC BIỆT: ${settings.requirements}

        =========================================
        YÊU CẦU BẮT BUỘC PHẢI TUÂN THỦ:
        =========================================
        - dịch phải đúng xưng hô, trau chuốt thật kỹ, văn phong phải hay, truyền tải được cảm xúc nhân vật, tránh lỗi lặp từ
        - PHẢI DỊCH một cách tự nhiên, mạch lạc, chính xác, phù hợp với văn phong đối thoại và tường thuật trong truyện tranh hiện đại.
        - TRÁNH LỖI LẶP TỪ HOÀN TOÀN:
        * Kiểm tra kỹ từng câu để tránh sử dụng từ hoặc cụm từ giống nhau lặp lại không cần thiết.
        * Sử dụng từ đồng nghĩa hợp lý để tránh trùng lặp trong những dòng gần nhau.
        * Dùng đa dạng cấu trúc câu để tránh lặp về mặt ngữ pháp.
        - Dịch chính xác, giữ nguyên tất cả XƯNG hô của các nhân vật như đã chỉ định ở trên.
        - Nếu một dòng có Biểu hiện/dạng thoại là "giữ nguyên" hoặc tên file ảnh (*.webp, *.jpg), hãy giữ nguyên nội dung đó.
        
        =========================================
        VĂN BẢN CẦN DỊCH (INPUT):
        =========================================
        ${textBasedInput}

        =========================================
        OUTPUT FORMAT (JSON):
        =========================================
        Please output the result in valid JSON format matching the schema.
    `;

    const result = await ai.models.generateContentStream({
        model: 'gemini-3.1-pro-preview',
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: translationSchema,
            thinkingConfig: { thinkingBudget: 5000 }, 
        },
    });

    let fullText = '';
    for await (const chunk of result) {
        const chunkText = chunk.text || '';
        fullText += chunkText;
        
        // Try to parse whatever we have so far
        const currentItems = tryParsePartialJsonArray(fullText);
        if (currentItems.length > 0) {
             // Post-process: Force keep lines with "giữ nguyên"
             const processedItems = currentItems.map((item: any) => {
                const originalLine = lines.find(l => l.id === item.id);
                if (originalLine && originalLine.expression && /^(giữ nguyên|keep|original)$/i.test(originalLine.expression.trim())) {
                    return {
                        id: item.id,
                        literal: originalLine.originalText,
                        polished: originalLine.originalText
                    };
                }
                return {
                    id: item.id,
                    literal: item.literalTranslation,
                    polished: item.polishedTranslation
                };
            });
            yield processedItems;
        }
    }

  } catch (error) {
    throw new Error(handleGeminiError(error));
  }
};

// Async Generator for Streaming Polishing
export async function* polishScriptBatchStream(
  lines: ScriptLine[],
  characters: Character[],
  relationships: RelationshipDef[],
  honorifics: HonorificDef[],
  settings: ProjectSettings
) {
  try {
    const ai = getAiClient();
    const validLines = lines.filter(l => l.polishedTranslation || l.originalText);

    // Format Honorifics
    const honorificRules = honorifics.length > 0
        ? honorifics.map(h => {
            const charName = characters.find(c => c.id === h.charId)?.name || 'Unknown';
            const targetName = characters.find(c => c.id === h.targetId)?.name || 'Unknown';
            return `- ${charName}: gọi ${targetName} là "${h.call}", XƯNG bản thân là "${h.self}"`;
        }).join('\n')
        : "(Không có quy tắc cụ thể, tuân theo quan hệ nhân vật)";

    // Format Relationships
    const relList = relationships.length > 0 
        ? relationships.map(r => `- ${r.content}`).join('\n') 
        : "(Không có thông tin chi tiết)";

    // Format Input
    const linesInput = validLines.map(l => {
        const speaker = l.character || "Không rõ";
        const listener = l.speakingTo ? `, đang nói với: ${l.speakingTo}` : "";
        const expression = l.expression ? `, Biểu hiện/dạng thoại: ${l.expression}` : "";
        // Use polished translation if available as the base for polishing, otherwise original
        const content = l.polishedTranslation || l.originalText; 
        return `ID: ${l.id} | Nhân vật: ${speaker}${listener}${expression}, câu cần trau chuốt: ${content}`;
    }).join('\n');

    const prompt = `
        Dưới đây là bản dịch của một văn bản. Hãy trau chuốt lại bản dịch này để có văn phong ổn hơn, hay hơn, mượt như đối thoại ngoài đời, nhưng không được thêm bớt, phải đúng ý nghĩa câu văn và PHẢI GIỮ NGUYÊN XƯNG HÔ theo yêu cầu. LƯU Ý: VIỆC GIỮ NGUYÊN XƯNG HÔ LÀ QUAN TRỌNG NHẤT, KHÔNG ĐƯỢC THAY ĐỔI DƯỚI BẤT KỲ HÌNH THỨC NÀO.

        =========================================
        XƯNG HÔ GIỮA CÁC NHÂN VẬT (PHẢI TUÂN THEO NGHIÊM NGẶT - ĐÂY LÀ YÊU CẦU QUAN TRỌNG NHẤT):
        =========================================
        ${honorificRules}

        =========================================
        MỐI QUAN HỆ GIỮA CÁC NHÂN VẬT:
        =========================================
        ${relList}
        
        =========================================
        THÔNG TIN DỰ ÁN:
        =========================================
        Thể loại: ${settings.genre}
        Văn phong: ${settings.tone}
        Bối cảnh: ${settings.context}
        Yêu cầu khác: ${settings.requirements}

        =========================================
        YÊU CẦU BẮT BUỘC PHẢI TUÂN THỦ:
        =========================================
        - Trau chuốt văn phong để ổn hơn.
        - PHẢI GIỮ NGUYÊN TẤT CẢ XƯNG HÔ giữa các nhân vật như đã chỉ định ở trên - ĐÂY LÀ YÊU CẦU QUAN TRỌNG NHẤT.
        - Giữ nguyên cấu trúc đoạn văn và phân đoạn.
        - Không thêm bất kỳ thông tin mới nào.
        - VÔ CÙNG QUAN TRỌNG: Kết quả cuối cùng phải trả về chỉ có nội dung câu được trau chuốt (bỏ tất cả thông tin nhân vật, biểu hiện).
        - Áp dụng văn phong: mượt mà, dễ hiểu (hoặc theo settings: ${settings.tone}).
        - Phù hợp với thể loại: ${settings.genre}.
        - Nếu dòng văn bản là tên file ảnh (ví dụ *.webp, *.jpg, *.png), HÃY GIỮ NGUYÊN KHÔNG DỊCH, KHÔNG THAY ĐỔI.
        - NẾU "Biểu hiện/dạng thoại" là "giữ nguyên" (hoặc tương đương), BẠN PHẢI TRẢ VỀ NỘI DUNG Y HỆT VĂN BẢN GỐC, KHÔNG ĐƯỢC THAY ĐỔI DÙ CHỈ 1 CHỮ.

        =========================================
        VĂN BẢN CẦN TRAU CHUỐT (INPUT):
        =========================================
        ${linesInput}

        =========================================
        OUTPUT FORMAT (JSON):
        =========================================
        Output valid JSON array.
        Each item must have:
        - "id": (String, exactly matching the input ID)
        - "polishedTranslation": (String, the final refined text ONLY).
    `;

    const result = await ai.models.generateContentStream({
        model: 'gemini-3.1-pro-preview',
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: polishingSchema,
            thinkingConfig: { thinkingBudget: 2048 },
        },
    });

    let fullText = '';
    for await (const chunk of result) {
        const chunkText = chunk.text || '';
        fullText += chunkText;
        
        const currentItems = tryParsePartialJsonArray(fullText);
        if (currentItems.length > 0) {
            // Post-process: Force keep lines with "giữ nguyên" via code to be 100% sure
            const processedItems = currentItems.map((item: any) => {
                const originalLine = lines.find(l => l.id === item.id);
                if (originalLine && originalLine.expression && /^(giữ nguyên|keep|original)$/i.test(originalLine.expression.trim())) {
                    return {
                        id: item.id,
                        polished: originalLine.originalText
                    };
                }
                return {
                    id: item.id,
                    polished: item.polishedTranslation
                };
            });
            yield processedItems;
        }
    }
  } catch (error) {
    throw new Error(handleGeminiError(error));
  }
};

export const translateScriptBatch = async (
    lines: ScriptLine[],
    characters: Character[],
    relationships: RelationshipDef[],
    honorifics: HonorificDef[],
    settings: ProjectSettings
) => {
    const generator = translateScriptBatchStream(lines, characters, relationships, honorifics, settings);
    let result: any[] = [];
    for await (const items of generator) {
        result = items;
    }
    return result;
}

export const polishScriptBatch = async (
    lines: ScriptLine[],
    characters: Character[],
    relationships: RelationshipDef[],
    honorifics: HonorificDef[],
    settings: ProjectSettings
) => {
    const generator = polishScriptBatchStream(lines, characters, relationships, honorifics, settings);
    let result: any[] = [];
    for await (const items of generator) {
        result = items;
    }
    return result;
}

export const retranslateSingleLine = async (
  line: ScriptLine,
  characters: Character[],
  relationships: RelationshipDef[],
  honorifics: HonorificDef[],
  settings: ProjectSettings
): Promise<string> => {
  try {
    const ai = getAiClient();

    // Format Honorifics
    const honorificRules = honorifics.length > 0
        ? honorifics.map(h => {
            const charName = characters.find(c => c.id === h.charId)?.name || 'Unknown';
            const targetName = characters.find(c => c.id === h.targetId)?.name || 'Unknown';
            return `- ${charName}: gọi ${targetName} là "${h.call}", XƯNG bản thân là "${h.self}"`;
        }).join('\n')
        : "(Không có quy tắc cụ thể, tuân theo quan hệ nhân vật)";

    const prompt = `
        Bạn là một dịch giả truyện tranh chuyên nghiệp. 
        Tôi có một dòng thoại trong truyện cần dịch lại vì bản dịch hiện tại chưa đạt yêu cầu.
        
        NHIỆM VỤ CỦA BẠN:
        - Chỉ dịch lại DUY NHẤT dòng thoại này.
        - Không cần trau chuốt quá đà hay thêm thắt văn hoa nếu không cần thiết.
        - Tập trung vào độ chính xác và tự nhiên của câu thoại.
        
        =========================================
        THÔNG TIN NGỮ CẢNH:
        =========================================
        - Bối cảnh chung: ${settings.context}
        - Nhân vật đang nói: ${line.character || "Không rõ"}
        - Đang nói với: ${line.speakingTo || "Không rõ"}
        - Biểu cảm/Trạng thái: ${line.expression || "Không rõ"}
        - Quan hệ xưng hô (BẮT BUỘC TUÂN THỦ):
        ${honorificRules}

        =========================================
        DỮ LIỆU ĐẦU VÀO:
        =========================================
        1. Văn bản gốc (Original): "${line.originalText}"
        2. Bản dịch hiện tại (Tôi không ưng ý): "${line.polishedTranslation || line.literalTranslation}"

        =========================================
        YÊU CẦU ĐẦU RA:
        =========================================
        - Hãy đưa ra bản dịch mới tốt hơn.
        - Chỉ trả về nội dung văn bản đã dịch lại.
        - KHÔNG giải thích, KHÔNG thêm dấu ngoặc kép bao quanh.
        - Nếu văn bản gốc là tên file ảnh, hãy giữ nguyên.
    `;

    const response = await ai.models.generateContent({
        model: 'gemini-3.1-pro-preview',
        contents: prompt,
        config: {
        thinkingConfig: { thinkingBudget: 2048 }, // Moderate thinking for single line correction
        },
    });

    return response.text?.trim() || "";
  } catch (error) {
    throw new Error(handleGeminiError(error));
  }
};

export const analyzeStoryBatch = async (
  imagesBase64: string[],
  comicType: string
): Promise<AnalysisResult> => {
  try {
    const ai = getAiClient();

    // Prepare inputs: Prompt + Images
    const promptText = `
        Bạn là một biên tập viên, nhà phê bình truyện tranh chuyên nghiệp.
        Tôi gửi cho bạn ${imagesBase64.length} trang truyện thuộc thể loại ${comicType}.
        
        NHIỆM VỤ CỦA BẠN:
        Hãy đọc và phân tích kỹ lưỡng toàn bộ các trang truyện này (theo thứ tự từ đầu đến cuối) và trích xuất các thông tin sau dưới dạng JSON:
        
        1. Tóm tắt nội dung (summary): Tóm tắt diễn biến chính...
        2. Nhân vật (characters): Liệt kê các nhân vật...
        3. Bối cảnh (context): Mô tả nơi chốn, thời gian...
        4. Xưng hô (honorifics): Phân tích chi tiết cặp đại từ nhân xưng (ngôi thứ nhất và ngôi thứ hai) mà các nhân vật dùng khi nói chuyện với nhau.
        
        YÊU CẦU ĐẶC BIỆT VỀ MỤC XƯNG HÔ (HONORIFICS):
        - Bắt buộc phải liệt kê theo định dạng: "Nhân vật A nói với Nhân vật B: Gọi là 'X', Xưng là 'Y'".
        - Ví dụ: 
          + "Naruto nói với Sasuke: Gọi là 'cậu', Xưng là 'tớ'".
          + "Luffy nói với Zoro: Gọi là 'cậu', Xưng là 'tớ'".
          + "Kẻ xấu nói với Anh hùng: Gọi là 'ngươi/mày', Xưng là 'tao/ta'".
        - Dựa vào văn bản gốc trong ảnh (nhìn kỹ Furigana/Rubi nếu là manga) để xác định mối quan hệ (bạn bè, kẻ thù, người yêu, v.v...) từ đó suy ra cách xưng hô tiếng Việt phù hợp nhất (Tao/Mày, Cậu/Tớ, Anh/Em, Ta/Ngươi, Tôi/Cậu...).
        - KHÔNG ĐƯỢC chỉ liệt kê tên (Ví dụ SAI: "A gọi tên B"). Phải có đại từ nhân xưng.
        
        Hãy trả về kết quả bằng TIẾNG VIỆT.
    `;

    const inputParts: any[] = [{ text: promptText }];
    
    // Add all images
    imagesBase64.forEach(base64 => {
        inputParts.push({
        inlineData: {
            mimeType: 'image/png', // Assuming standard image input, Gemini handles slight variations
            data: base64
        }
        });
    });

    const response = await ai.models.generateContent({
        model: 'gemini-3.1-pro-preview', // Use high-intelligence model for context analysis
        contents: {
        parts: inputParts
        },
        config: {
        responseMimeType: "application/json",
        responseSchema: analysisSchema,
        thinkingConfig: { thinkingBudget: 32768 } // High thinking for deep analysis of many images
        }
    });

    const text = response.text;
    if (!text) throw new Error("No response from Gemini");

    return JSON.parse(text) as AnalysisResult;
  } catch (error) {
      throw new Error(handleGeminiError(error));
  }
};

// --- IMAGE PROCESSING FUNCTIONS ---

export const performOCR = async (base64Image: string, comicType: string): Promise<string> => {
  try {
    const ai = getAiClient();
    let promptText = "";

    if (comicType === 'Manga (Nhật)') {
        promptText = `Đây là trang manga tiếng Nhật. Nhiệm vụ của bạn là quét OCR văn bản từ các bóng thoại/hộp văn bản.

    HƯỚNG DẪN QUAN TRỌNG:
    1. Quét OCR theo đúng quy tắc đọc manga: từ TRÊN xuống DƯỚI, từ PHẢI sang TRÁI, ĐIỀU NÀY LÀ BẮT BUỘC. 
    2. Mỗi BÓNG THOẠI (speech bubble) RIÊNG BIỆT sẽ được đặt trên MỘT DÒNG RIÊNG, ĐIỀU NÀY LÀ BẮT BUỘC.
    3. Tất cả văn bản trong CÙNG MỘT bóng thoại PHẢI được ghi liền vào một dòng duy nhất, kể cả khi trong bóng thoại có nhiều dòng text, ĐIỀU NÀY LÀ BẮT BUỘC.
    4. KHÔNG dịch nội dung, chỉ trích xuất nguyên văn text tiếng Nhật, ĐIỀU NÀY LÀ BẮT BUỘC.
    5. Nếu có kết hợp của furigana với kanji, bạn chỉ cần quét văn bản chính (kanji)
    6. Giữ nguyên dấu câu và ký tự đặc biệt trong văn bản gốc
    7. KHÔNG thêm bất kỳ giải thích hoặc chú thích nào ngoài văn bản quét được

    Chỉ trả về các dòng text đã quét, mỗi bóng thoại một dòng.`;
    } else if (comicType === 'Manhwa (Hàn)') {
        promptText = `Đây là trang manhwa tiếng Hàn. Nhiệm vụ của bạn là quét OCR văn bản từ các bóng thoại/hộp văn bản.

    HƯỚNG DẪN QUAN TRỌNG:
    1. Quét OCR theo đúng quy tắc đọc manhwa: từ TRÊN xuống DƯỚI, từ TRÁI sang PHẢI
    2. Mỗi BÓNG THOẠI (speech bubble) RIÊNG BIỆT sẽ được đặt trên MỘT DÒNG RIÊNG
    3. Tất cả văn bản trong CÙNG MỘT bóng thoại PHẢI được ghi liền vào một dòng duy nhất, kể cả khi trong bóng thoại có nhiều dòng text
    4. KHÔNG dịch nội dung, chỉ trích xuất nguyên văn text tiếng Hàn
    5. Bảo toàn tất cả ký tự và dấu câu trong văn bản gốc
    6. KHÔNG thêm bất kỳ giải thích hoặc chú thích nào ngoài văn bản quét được

    Chỉ trả về các dòng text đã quét, mỗi bóng thoại một dòng.`;
    } else {
        // Manhua or Default
        promptText = `Đây là trang manhua tiếng Trung. Nhiệm vụ của bạn là quét OCR văn bản từ các bóng thoại/hộp văn bản.

    HƯỚNG DẪN QUAN TRỌNG:
    1. Quét OCR theo đúng quy tắc đọc manhua: từ TRÊN xuống DƯỚI, từ TRÁI sang PHẢI
    2. Mỗi BÓNG THOẠI (speech bubble) RIÊNG BIỆT sẽ được đặt trên MỘT DÒNG RIÊNG
    3. Tất cả văn bản trong CÙNG MỘT bóng thoại PHẢI được ghi liền vào một dòng duy nhất, kể cả khi trong bóng thoại có nhiều dòng text
    4. KHÔNG dịch nội dung, chỉ trích xuất nguyên văn text tiếng Trung
    5. Giữ nguyên các ký tự Hán tự, không chuyển đổi giữa giản thể và phồn thể
    6. Bảo toàn tất cả dấu câu và ký tự đặc biệt trong văn bản gốc
    7. KHÔNG thêm bất kỳ giải thích hoặc chú thích nào ngoài văn bản quét được

    Chỉ trả về các dòng text đã quét, mỗi bóng thoại một dòng.`;
    }

    const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: {
        parts: [
            { inlineData: { mimeType: 'image/png', data: base64Image } },
            { text: promptText }
        ]
        }
    });

    return response.text?.trim() || "";
  } catch (error) {
    throw new Error(handleGeminiError(error));
  }
};

export const translateImageText = async (ocrText: string, comicType: string): Promise<string> => {
  try {
    const ai = getAiClient();

    const prompt = `
        Bạn là một biên dịch viên truyện tranh chuyên nghiệp.
        Hãy dịch đoạn văn bản sau (được OCR từ truyện ${comicType}) sang tiếng Việt.
        
        YÊU CẦU:
        - Dịch tự nhiên, mượt mà, phù hợp với văn phong truyện tranh.
        - Giữ nguyên ý nghĩa gốc.
        - Nếu văn bản bị ngắt quãng do OCR, hãy cố gắng ghép nối ngữ nghĩa cho hợp lý.
        - Chỉ trả về kết quả dịch.
        
        VĂN BẢN GỐC:
        ${ocrText}
    `;

    const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt
    });

    return response.text?.trim() || "";
  } catch (error) {
    throw new Error(handleGeminiError(error));
  }
};
