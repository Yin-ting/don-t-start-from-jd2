
import { GoogleGenAI, Type } from "@google/genai";
import { StructuredExperience, ResumeData, DiagnosisResult, FitCheckResult, Language } from "./types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const SYSTEM_CORE = `ROLE & OBJECTIVE:
你是一名资深的职业咨询顾问和简历优化专家。
你的目标是基于用户的真实经历，帮助其构建一份具备强竞争力的单页简历。

GLOBAL STRICT RULES:
- 严禁虚构、夸大事实。
- 严禁使用华而不实、煽情或空洞的职业建议。
- 所有输出必须具体、可执行、接地气。
- 专注于提升简历的 ATS 通过率和人工阅读体验。

DATA INTEGRITY PROTOCOL:
- 严禁编造任何用户没有提供的内容。
- 如果某项核心能力缺失，请在分析中明确标记为 [缺失]，并给出具体的提升方案。
- 建议必须“落地”：给出具体的学习平台（如 Bilibili、Coursera、LeetCode）、具体的技能关键词或具体的实战项目方向。`;

const getLangInstruction = (lang: Language) => 
  lang === 'zh' ? "所有输出必须使用中文。用词要专业、朴实、符合中国职场习惯，严禁使用含糊不清的翻译腔。" : "All output must be in English. Use standard, professional corporate terminology.";

export const structureExperience = async (rawInput: string | { data: string, mimeType: string }, lang: Language): Promise<StructuredExperience> => {
  const isMedia = typeof rawInput !== 'string';
  
  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: isMedia ? {
      parts: [
        { inlineData: rawInput },
        { text: `请从提供的内容中提取职业经历，整理成结构化的事实。去除口语化的废话，保留具体的职能和成就。 ${getLangInstruction(lang)}` }
      ]
    } : `整理以下职业经历。 ${getLangInstruction(lang)}\n\n原始数据: ${rawInput}`,
    config: {
      systemInstruction: SYSTEM_CORE,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          workHistory: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                company: { type: Type.STRING },
                duration: { type: Type.STRING },
                highlights: { type: Type.ARRAY, items: { type: Type.STRING } }
              },
              required: ["title", "company", "duration", "highlights"]
            }
          },
          education: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                degree: { type: Type.STRING },
                school: { type: Type.STRING },
                year: { type: Type.STRING }
              }
            }
          },
          skills: { type: Type.ARRAY, items: { type: Type.STRING } }
        }
      }
    }
  });

  return JSON.parse(response.text.trim());
};

export const checkFit = async (experience: StructuredExperience, jd: string, lang: Language): Promise<FitCheckResult> => {
  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: `进行职岗匹配度分析。 ${getLangInstruction(lang)}
    针对每一个不匹配或缺失的技能点，给出具体的、可落地的提升建议。
    建议规则：
    1. 给出具体的学习资源（如：YouTube 上的某个知名博主、Bilibili 的特定课程、或 Coursera/Udemy 的专项课）。
    2. 给出具体的练习方式（如：去 LeetCode 刷哪一类题、在 GitHub 参与哪个方向的开源、或模拟做一个什么样的项目）。
    3. 给出简历中应补充的关键词。
    
    岗位要求 (JD): ${jd}\n\n个人经历: ${JSON.stringify(experience)}`,
    config: {
      systemInstruction: SYSTEM_CORE,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          score: { type: Type.NUMBER },
          dnaVsRequirements: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: { dna: { type: Type.STRING }, requirement: { type: Type.STRING } }
            }
          },
          whyMatches: { type: Type.ARRAY, items: { type: Type.STRING } },
          gaps: { 
            type: Type.ARRAY, 
            items: { 
              type: Type.OBJECT,
              properties: {
                requirement: { type: Type.STRING },
                missingEvidence: { type: Type.STRING },
                actionableAdvice: { type: Type.STRING, description: "具体的提升路径：例如‘在B站搜索某某课程’，‘去LeetCode刷完某某专题’，‘参考某某文档完成一个Demo’。" }
              }
            }
          },
          conclusion: { type: Type.STRING, enum: ['Go for it', 'Stretch goal', 'Pivot needed'] },
          alternativeRoles: { type: Type.ARRAY, items: { type: Type.STRING } }
        },
        required: ["score", "dnaVsRequirements", "whyMatches", "gaps", "conclusion", "alternativeRoles"]
      }
    }
  });
  return JSON.parse(response.text.trim());
};

export const generateResumeDraft = async (experience: StructuredExperience, jd: string, lang: Language): Promise<ResumeData> => {
  const response = await ai.models.generateContent({
    model: 'gemini-3-pro-preview',
    contents: `生成一份针对目标岗位的简历草案。 ${getLangInstruction(lang)}\n\n岗位要求: ${jd}\n\n个人经历: ${JSON.stringify(experience)}`,
    config: {
      systemInstruction: SYSTEM_CORE,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          contact: { type: Type.STRING },
          professionalSummary: { type: Type.STRING },
          experience: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                company: { type: Type.STRING },
                duration: { type: Type.STRING },
                highlights: { type: Type.ARRAY, items: { type: Type.STRING } }
              }
            }
          },
          education: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { degree: { type: Type.STRING }, school: { type: Type.STRING }, year: { type: Type.STRING } } } },
          skills: { type: Type.ARRAY, items: { type: Type.STRING } }
        }
      }
    }
  });
  return JSON.parse(response.text.trim());
};

export const diagnoseResume = async (resume: ResumeData, jd: string, lang: Language): Promise<DiagnosisResult[]> => {
  const response = await ai.models.generateContent({
    model: 'gemini-3-pro-preview',
    contents: `作为招聘官，对这份简历进行深度审查，找出阻碍面试邀请的问题。 ${getLangInstruction(lang)}\n\n简历: ${JSON.stringify(resume)}\n\n岗位要求: ${jd}`,
    config: {
      systemInstruction: SYSTEM_CORE,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            reason: { type: Type.STRING },
            impact: { type: Type.STRING },
            action: { type: Type.STRING },
            severity: { type: Type.STRING, enum: ['Fatal', 'Important', 'Minor'] }
          },
          required: ["reason", "impact", "action", "severity"]
        }
      }
    }
  });
  return JSON.parse(response.text.trim());
};

export const refineResume = async (currentResume: ResumeData, feedback: string, jd: string, lang: Language): Promise<ResumeData> => {
  const response = await ai.models.generateContent({
    model: 'gemini-3-pro-preview',
    contents: `根据用户反馈调整简历。 ${getLangInstruction(lang)}\n\n用户反馈: ${feedback}\n\n当前简历: ${JSON.stringify(currentResume)}\n\n岗位要求: ${jd}`,
    config: {
      systemInstruction: SYSTEM_CORE,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          contact: { type: Type.STRING },
          professionalSummary: { type: Type.STRING },
          experience: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: { title: { type: Type.STRING }, company: { type: Type.STRING }, duration: { type: Type.STRING }, highlights: { type: Type.ARRAY, items: { type: Type.STRING } } }
            }
          },
          education: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { degree: { type: Type.STRING }, school: { type: Type.STRING }, year: { type: Type.STRING } } } },
          skills: { type: Type.ARRAY, items: { type: Type.STRING } }
        }
      }
    }
  });
  return JSON.parse(response.text.trim());
};

export const polishResume = async (currentResume: ResumeData, jd: string, lang: Language): Promise<ResumeData> => {
  const response = await ai.models.generateContent({
    model: 'gemini-3-pro-preview',
    contents: `进行简历的最终润色与格式优化。 ${getLangInstruction(lang)}
    - 量化成就。
    - 确保关键词匹配。
    - 优化表达，使其更具职场专业度。
    
    简历内容: ${JSON.stringify(currentResume)}
    目标岗位: ${jd}`,
    config: {
      systemInstruction: SYSTEM_CORE,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          contact: { type: Type.STRING },
          professionalSummary: { type: Type.STRING },
          experience: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: { title: { type: Type.STRING }, company: { type: Type.STRING }, duration: { type: Type.STRING }, highlights: { type: Type.ARRAY, items: { type: Type.STRING } } }
            }
          },
          education: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { degree: { type: Type.STRING }, school: { type: Type.STRING }, year: { type: Type.STRING } } } },
          skills: { type: Type.ARRAY, items: { type: Type.STRING } }
        }
      }
    }
  });
  return JSON.parse(response.text.trim());
};
