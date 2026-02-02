
import React, { useState, useCallback, useRef, useEffect } from 'react';
import { Step, StructuredExperience, ResumeData, DiagnosisResult, InputMethod, FitCheckResult, Language } from './types';
import { structureExperience, generateResumeDraft, diagnoseResume, refineResume, checkFit, polishResume } from './geminiService';
import ResumePreview from './components/ResumePreview';

const App: React.FC = () => {
  const [currentStep, setCurrentStep] = useState<Step>(Step.BRAINSTORM);
  const [loading, setLoading] = useState(false);
  const [loadingStage, setLoadingStage] = useState(0);
  const [progress, setProgress] = useState(0);
  const [inputMethod, setInputMethod] = useState<InputMethod>('text');
  const [language, setLanguage] = useState<Language>('zh');
  
  // App Data State
  const [rawExperience, setRawExperience] = useState('');
  const [structuredExp, setStructuredExp] = useState<StructuredExperience | null>(null);
  const [targetJD, setTargetJD] = useState('');
  const [fitCheck, setFitCheck] = useState<FitCheckResult | null>(null);
  const [resumeData, setResumeData] = useState<ResumeData | null>(null);
  const [diagnosis, setDiagnosis] = useState<DiagnosisResult[]>([]);
  const [refinementInput, setRefinementInput] = useState('');
  
  // Voice Recognition State
  const [isRecording, setIsRecording] = useState(false);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = true;
      recognitionRef.current.interimResults = true;
      recognitionRef.current.lang = language === 'zh' ? 'zh-CN' : 'en-US';

      recognitionRef.current.onresult = (event: any) => {
        let finalTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) finalTranscript += event.results[i][0].transcript;
        }
        if (finalTranscript) setRawExperience(prev => prev + (prev.endsWith(' ') || prev === '' ? '' : ' ') + finalTranscript);
      };
      recognitionRef.current.onerror = () => setIsRecording(false);
      recognitionRef.current.onend = () => setIsRecording(false);
    }
  }, [language]);

  // Enhanced Loading Progress Simulation
  useEffect(() => {
    let interval: any;
    if (loading) {
      setProgress(0);
      setLoadingStage(0);
      interval = setInterval(() => {
        setProgress(prev => {
          if (prev < 90) {
            const increment = Math.random() * 5;
            const newProgress = prev + increment;
            if (newProgress > 30 && newProgress < 60) setLoadingStage(1);
            if (newProgress >= 60) setLoadingStage(2);
            return newProgress;
          }
          return prev;
        });
      }, 500);
    } else {
      setProgress(0);
      setLoadingStage(0);
    }
    return () => clearInterval(interval);
  }, [loading]);

  const loadingMessages = language === 'zh' ? [
    "正在解析文档内容...",
    "正在识别职业成就...",
    "正在整理经历细节..."
  ] : [
    "Parsing document content...",
    "Identifying key achievements...",
    "Structuring experience details..."
  ];

  const toggleRecording = () => {
    if (isRecording) recognitionRef.current?.stop();
    else {
      try {
        recognitionRef.current?.start();
        setIsRecording(true);
      } catch (e) {
        alert(language === 'zh' ? '语音识别启动失败，请检查麦克风权限' : 'Voice recognition failed to start.');
      }
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const base64 = (reader.result as string).split(',')[1];
        const result = await structureExperience({ data: base64, mimeType: file.type }, language);
        setStructuredExp(result);
        setCurrentStep(Step.REVIEW_DOC);
      };
      reader.readAsDataURL(file);
    } catch (error) { 
      alert(language === 'zh' ? '解析失败，建议直接复制文本输入' : 'Parsing failed. Try copy-pasting text.'); 
    } finally { 
      setLoading(false); 
    }
  };

  const handleBrainstormSubmit = async () => {
    if (!rawExperience.trim()) return;
    setLoading(true);
    try {
      const result = await structureExperience(rawExperience, language);
      setStructuredExp(result);
      setCurrentStep(Step.REVIEW_DOC);
    } catch (error) { alert('Error processing content.'); } finally { setLoading(false); }
  };

  const handleJDSubmit = async () => {
    if (!targetJD.trim() || !structuredExp) return;
    setLoading(true);
    try {
      const check = await checkFit(structuredExp, targetJD, language);
      setFitCheck(check);
      setCurrentStep(Step.FIT_CHECK);
    } catch (error) { alert('Analysis failed.'); } finally { setLoading(false); }
  };

  const handleProceedToResume = async () => {
    if (!structuredExp || !targetJD) return;
    setLoading(true);
    try {
      const draft = await generateResumeDraft(structuredExp, targetJD, language);
      setResumeData(draft);
      setCurrentStep(Step.DIAGNOSIS);
      const diag = await diagnoseResume(draft, targetJD, language);
      setDiagnosis(diag);
    } finally { setLoading(false); }
  };

  const handleRefine = async () => {
    if (!refinementInput.trim() || !resumeData) return;
    setLoading(true);
    try {
      const updated = await refineResume(resumeData, refinementInput, targetJD, language);
      setResumeData(updated);
      setRefinementInput('');
      const newDiagnosis = await diagnoseResume(updated, targetJD, language);
      setDiagnosis(newDiagnosis);
    } finally { setLoading(false); }
  };

  const handleFinalPolish = async () => {
    if (!resumeData) return;
    setLoading(true);
    try {
      const polished = await polishResume(resumeData, targetJD, language);
      setResumeData(polished);
      setCurrentStep(Step.FINAL_POLISH);
      setDiagnosis([]);
    } finally { setLoading(false); }
  };

  // Fix: Added missing exportToDoc function to handle Word document export by wrapping HTML content
  const exportToDoc = useCallback(() => {
    if (!resumeData) return;
    const content = document.getElementById('resume-content')?.innerHTML || '';
    const header = "<html xmlns:o='urn:schemas-microsoft-com:office:office' " +
      "xmlns:w='urn:schemas-microsoft-com:office:word' " +
      "xmlns='http://www.w3.org/TR/REC-html40'>" +
      "<head><meta charset='utf-8'><title>Resume</title><style>" +
      "body { font-family: sans-serif; }" +
      "</style></head><body>";
    const footer = "</body></html>";
    const sourceHTML = header + content + footer;

    const blob = new Blob(['\ufeff', sourceHTML], {
      type: 'application/msword'
    });

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${resumeData.name || 'Resume'}.doc`;
    a.click();
    URL.revokeObjectURL(url);
  }, [resumeData]);

  // Fix: Added missing exportToTxt function to handle Markdown/Text formatted export
  const exportToTxt = useCallback(() => {
    if (!resumeData) return;
    const content = `
# ${resumeData.name?.toUpperCase() || 'RESUME'}
${resumeData.contact}

## PROFESSIONAL SUMMARY
${resumeData.professionalSummary}

## EXPERIENCE
${resumeData.experience?.map(exp => `
### ${exp.title} | ${exp.company}
**${exp.duration}**
${exp.highlights?.map(h => `* ${h}`).join('\n')}
`).join('\n')}

## EDUCATION
${resumeData.education?.map(edu => `* ${edu.degree} - ${edu.school} (${edu.year})`).join('\n')}

## SKILLS
${resumeData.skills?.join(', ')}
    `;
    const blob = new Blob([content.trim()], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${resumeData.name || 'Resume'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }, [resumeData]);

  const steps = [
    { id: Step.BRAINSTORM, label: language === 'zh' ? '输入经历' : 'Input Exp', icon: 'fa-pen-to-square' },
    { id: Step.REVIEW_DOC, label: language === 'zh' ? '查看库' : 'Review Base', icon: 'fa-database' },
    { id: Step.JD_ANALYSIS, label: language === 'zh' ? '匹配岗位' : 'Target JD', icon: 'fa-bullseye' },
    { id: Step.FIT_CHECK, label: language === 'zh' ? '分析报告' : 'Analysis', icon: 'fa-chart-simple' },
    { id: Step.DIAGNOSIS, label: language === 'zh' ? '精修' : 'Refine', icon: 'fa-stethoscope' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 selection:bg-blue-100 selection:text-blue-900">
      {/* Enhanced Loading Overlay */}
      {loading && (
        <div className="fixed inset-0 z-[100] bg-white/90 backdrop-blur-sm flex flex-col items-center justify-center animate-in fade-in duration-300">
          <div className="w-full max-w-md p-10 space-y-8 text-center">
            <div className="relative inline-block">
              <div className="w-24 h-24 border-4 border-slate-100 border-t-blue-600 rounded-full animate-spin"></div>
              <div className="absolute inset-0 flex items-center justify-center">
                 <i className="fas fa-bolt text-blue-600 text-2xl"></i>
              </div>
            </div>
            
            <div className="space-y-4">
              <h3 className="text-2xl font-black text-slate-900">{language === 'zh' ? 'AI 正在深度处理' : 'AI Processing'}</h3>
              <div className="space-y-2">
                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-blue-600 transition-all duration-500 ease-out"
                    style={{ width: `${progress}%` }}
                  ></div>
                </div>
                <div className="flex justify-between items-center text-[10px] font-black uppercase tracking-widest text-slate-400">
                   <span className="animate-pulse">{loadingMessages[loadingStage]}</span>
                   <span>{Math.round(progress)}%</span>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100">
              <p className="text-xs text-slate-400 leading-relaxed italic">
                {language === 'zh' ? "为了保证分析质量，AI 正在逐条审查您的经历，这通常需要 10-20 秒。" : "To ensure quality, AI is reviewing your experience line-by-line. This usually takes 10-20s."}
              </p>
            </div>
          </div>
        </div>
      )}

      <header className="bg-white/80 backdrop-blur-md border-b sticky top-0 z-50 px-6 py-4 no-print transition-all">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3 cursor-pointer group" onClick={() => setCurrentStep(Step.BRAINSTORM)}>
            <div className="w-10 h-10 bg-slate-900 rounded-xl flex items-center justify-center text-white font-bold group-hover:scale-105 transition-transform">D</div>
            <div>
              <h1 className="font-bold text-xl tracking-tight leading-none">Don't Start From JD</h1>
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">{language === 'zh' ? '真实的个人简历生成器' : 'Authentic Resume Builder'}</span>
            </div>
          </div>
          
          <div className="flex items-center gap-6">
            <nav className="hidden lg:flex items-center gap-6">
              {steps.map((s) => (
                <div key={s.id} className={`flex items-center gap-2 text-[10px] uppercase tracking-wider font-bold transition-all ${currentStep === s.id ? 'text-blue-600 border-b-2 border-blue-600 pb-1' : 'text-slate-300 hover:text-slate-500'}`}>
                  <i className={`fas ${s.icon}`}></i>
                  <span>{s.label}</span>
                </div>
              ))}
            </nav>
            <div className="flex bg-slate-100 rounded-xl p-1 border border-slate-200">
              <button onClick={() => setLanguage('zh')} className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all ${language === 'zh' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-400 hover:text-slate-600'}`}>中文</button>
              <button onClick={() => setLanguage('en')} className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all ${language === 'en' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-400 hover:text-slate-600'}`}>EN</button>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full p-6 md:p-10">
        {currentStep > Step.BRAINSTORM && (
          <button 
            onClick={() => setCurrentStep(currentStep - 1)} 
            className="mb-8 flex items-center gap-2 text-slate-400 hover:text-slate-900 transition-all text-xs font-bold uppercase tracking-widest no-print py-2 px-4 bg-white border border-slate-200 rounded-xl hover:shadow-sm"
          >
            <i className="fas fa-arrow-left"></i> {language === 'zh' ? '上一步' : 'Back'}
          </button>
        )}

        {/* STEP 0: BRAINSTORM */}
        {currentStep === Step.BRAINSTORM && (
          <div className="max-w-2xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-6 duration-700">
            <div className="text-center space-y-3">
              <h2 className="text-4xl font-black tracking-tight text-slate-900">{language === 'zh' ? '第一步：准备个人职业经历' : 'Step 1: Your Career Data'}</h2>
              <p className="text-slate-500 text-lg leading-relaxed">{language === 'zh' ? '不要直接照着岗位要求写简历。请先整理您真实的成就和经历，这才是您的核心竞争力。' : 'Stop copying job descriptions. Start with your real achievements and skills first.'}</p>
            </div>
            <div className="bg-white rounded-2xl shadow-sm border p-1.5 flex mb-8">
              <button onClick={() => setInputMethod('text')} className={`flex-1 py-3 rounded-xl text-sm font-bold transition-all ${inputMethod === 'text' ? 'bg-slate-900 text-white shadow-lg' : 'text-slate-500 hover:bg-slate-50'}`}>
                <i className="fas fa-keyboard mr-2"></i> {language === 'zh' ? '打字或语音输入' : 'Type or Speak'}
              </button>
              <button onClick={() => setInputMethod('file')} className={`flex-1 py-3 rounded-xl text-sm font-bold transition-all ${inputMethod === 'file' ? 'bg-slate-900 text-white shadow-lg' : 'text-slate-500 hover:bg-slate-50'}`}>
                <i className="fas fa-file-pdf mr-2"></i> {language === 'zh' ? '上传现有简历' : 'Upload Resume'}
              </button>
            </div>
            {inputMethod === 'text' ? (
              <div className="relative group">
                <textarea className="w-full h-96 p-8 border-2 border-slate-200 rounded-[2.5rem] focus:border-blue-500 outline-none bg-white text-lg leading-relaxed shadow-inner transition-all placeholder:text-slate-300" value={rawExperience} onChange={(e) => setRawExperience(e.target.value)} placeholder={language === 'zh' ? '请详细描述您做过的事，AI 会帮您自动提取其中的硬技能和高价值成就点...' : 'Describe your career journey here. AI will automatically extract hard skills and key wins...'} />
                <button onClick={toggleRecording} className={`absolute bottom-8 right-8 w-20 h-20 rounded-full flex items-center justify-center transition-all shadow-2xl hover:scale-105 active:scale-95 z-10 ${isRecording ? 'bg-red-500 animate-pulse text-white' : 'bg-slate-900 text-white'}`}><i className={`fas ${isRecording ? 'fa-stop' : 'fa-microphone'} text-2xl`}></i></button>
              </div>
            ) : (
              <div className="border-2 border-dashed border-slate-300 rounded-[2.5rem] p-16 text-center bg-white hover:border-blue-400 transition-all cursor-pointer relative group">
                <input type="file" className="absolute inset-0 opacity-0 cursor-pointer" onChange={handleFileUpload} accept=".pdf,image/*" />
                <div className="space-y-6">
                  <div className="w-24 h-24 bg-slate-50 rounded-full flex items-center justify-center mx-auto group-hover:scale-110 transition-transform"><i className="fas fa-file-arrow-up text-4xl text-slate-300"></i></div>
                  <div>
                    <p className="font-black text-xl text-slate-900">{language === 'zh' ? '点击或将现有简历文件拖到此处' : 'Drop your existing resume here'}</p>
                    <p className="text-slate-400 font-medium uppercase text-[10px] tracking-widest mt-2">支持 PDF, PNG, JPG</p>
                  </div>
                </div>
              </div>
            )}
            <button onClick={handleBrainstormSubmit} disabled={loading || !rawExperience.trim()} className="w-full bg-slate-900 text-white py-6 rounded-[2rem] font-black text-xl hover:bg-slate-800 disabled:bg-slate-200 shadow-xl hover:shadow-2xl transition-all flex items-center justify-center gap-3">
              {loading ? <i className="fas fa-spinner animate-spin"></i> : <i className="fas fa-check"></i>}
              {language === 'zh' ? '提取并解析经历' : 'Extract & Parse'}
            </button>
          </div>
        )}

        {/* STEP 1: REVIEW ASSETS */}
        {currentStep === Step.REVIEW_DOC && structuredExp && (
          <div className="max-w-4xl mx-auto space-y-10 animate-in fade-in duration-700">
            <div className="text-center">
              <h2 className="text-3xl font-black mb-2">{language === 'zh' ? '个人经历库' : 'Experience Base'}</h2>
              <p className="text-slate-400 font-medium">{language === 'zh' ? '这是从您的输入中提取的结构化事实，是生成新简历的源头。' : 'Extracted structured facts. This is the source for your new resume.'}</p>
            </div>
            <div className="bg-white rounded-[2.5rem] p-12 shadow-sm border border-slate-200 space-y-12">
              <div className="space-y-2">
                <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400">Professional Summary</h3>
                <p className="text-xl font-bold border-l-8 border-blue-500 pl-8 py-2 text-slate-800 leading-relaxed">{structuredExp.summary}</p>
              </div>
              <div className="space-y-8">
                {structuredExp.workHistory.map((work, idx) => (
                  <div key={idx} className="group">
                    <div className="flex justify-between items-start mb-3">
                      <h4 className="font-black text-xl text-slate-900">{work.title} @ {work.company}</h4>
                      <span className="text-sm font-bold text-slate-400 bg-slate-50 px-3 py-1 rounded-lg border">{work.duration}</span>
                    </div>
                    <ul className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {work.highlights.map((h, i) => (
                        <li key={i} className="text-sm text-slate-600 bg-slate-50 p-4 rounded-2xl border border-slate-100 flex items-start gap-3">
                          <span className="text-blue-500 mt-1"><i className="fas fa-check text-[10px]"></i></span>
                          <span className="leading-relaxed">{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              <div className="pt-8 border-t">
                <button onClick={() => setCurrentStep(Step.JD_ANALYSIS)} className="w-full bg-slate-900 text-white py-5 rounded-2xl font-black text-xl shadow-xl hover:bg-slate-800 flex items-center justify-center gap-3">
                   {language === 'zh' ? '下一步：输入目标岗位要求' : 'Next: Target JD'}
                   <i className="fas fa-arrow-right"></i>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: JD INPUT */}
        {currentStep === Step.JD_ANALYSIS && (
          <div className="max-w-2xl mx-auto space-y-8 animate-in slide-in-from-right-6 duration-700">
            <div className="text-center space-y-2">
              <h2 className="text-3xl font-black">{language === 'zh' ? '第二步：锁定目标岗位' : 'Step 2: Target JD'}</h2>
              <p className="text-slate-400">{language === 'zh' ? '请粘贴招聘启事 (JD) 内容。我们将对比您的经历与岗位的适配度。' : 'Paste the JD to check your match.'}</p>
            </div>
            <textarea className="w-full h-96 p-8 border-2 border-slate-200 rounded-[2.5rem] focus:border-blue-500 outline-none bg-white text-lg shadow-inner placeholder:text-slate-200" placeholder={language === 'zh' ? '在此粘贴岗位职责和任职要求内容...' : 'Paste JD content here...'} value={targetJD} onChange={(e) => setTargetJD(e.target.value)} />
            <button onClick={handleJDSubmit} disabled={loading || !targetJD.trim()} className="w-full bg-slate-900 text-white py-6 rounded-3xl font-black text-xl hover:bg-slate-800 disabled:bg-slate-200 shadow-xl transition-all">
              {loading ? <i className="fas fa-spinner animate-spin"></i> : (language === 'zh' ? '开始匹配度分析' : 'Start Fit Analysis')}
            </button>
          </div>
        )}

        {/* STEP 3: FIT CHECK */}
        {currentStep === Step.FIT_CHECK && fitCheck && (
          <div className="max-w-4xl mx-auto space-y-12 animate-in fade-in zoom-in-95 duration-700">
            <div className="bg-white p-12 rounded-[2.5rem] border shadow-sm flex flex-col md:flex-row items-center justify-between gap-12 relative overflow-hidden">
               <div className="absolute top-0 right-0 w-64 h-64 bg-slate-50 rounded-full -mr-32 -mt-32 -z-10"></div>
              <div className="space-y-4 text-center md:text-left">
                <h2 className="text-4xl font-black tracking-tight">{language === 'zh' ? '职岗匹配分析报告' : 'Fit Report'}</h2>
                <div className="flex items-center gap-4 justify-center md:justify-start">
                   <div className="text-5xl font-black text-slate-900">{fitCheck.score}%</div>
                   <div className="h-12 w-0.5 bg-slate-200"></div>
                   <div className="text-slate-400 font-bold uppercase tracking-widest text-[10px] leading-tight">Match<br/>Score</div>
                </div>
              </div>
              <div className={`px-10 py-6 rounded-3xl font-black text-2xl uppercase tracking-tighter shadow-xl transform rotate-1 ${fitCheck.conclusion === 'Go for it' ? 'bg-green-100 text-green-700' : fitCheck.conclusion === 'Stretch goal' ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'}`}>
                {fitCheck.conclusion}
              </div>
            </div>
            
            <div className="grid md:grid-cols-2 gap-8">
              <div className="bg-white p-10 rounded-[2.5rem] border shadow-sm space-y-6">
                <h3 className="font-black flex items-center gap-3 text-slate-900">
                  <i className="fas fa-arrows-left-right text-blue-500"></i> {language === 'zh' ? '核心对齐情况' : 'Key Alignment'}
                </h3>
                <div className="space-y-4">
                  {fitCheck.dnaVsRequirements.map((item, i) => (
                    <div key={i} className="flex flex-col gap-2 p-5 bg-slate-50 rounded-3xl border border-slate-100 group hover:bg-white hover:shadow-md transition-all">
                      <div className="text-[9px] font-black uppercase text-blue-600 tracking-widest">{language === 'zh' ? '您的经历' : 'Your Exp'}</div>
                      <div className="font-bold text-sm text-slate-900">{item.dna}</div>
                      <div className="h-px bg-slate-200 w-8"></div>
                      <div className="text-[9px] font-black uppercase text-slate-400 tracking-widest">{language === 'zh' ? '岗位需求' : 'Requirement'}</div>
                      <div className="text-sm text-slate-600">{item.requirement}</div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="space-y-8">
                <div className="bg-white p-10 rounded-[2.5rem] border-l-[12px] border-l-green-500 shadow-sm">
                  <h3 className="font-black mb-4 flex items-center gap-3 text-green-600"><i className="fas fa-check"></i> {language === 'zh' ? '适配亮点' : 'Highlights'}</h3>
                  <ul className="space-y-3">
                    {fitCheck.whyMatches.map((p, i) => <li key={i} className="text-sm font-medium text-slate-700 flex items-start gap-2"><i className="fas fa-circle-check text-green-300 mt-1 text-[10px]"></i>{p}</li>)}
                  </ul>
                </div>
                <div className="bg-white p-10 rounded-[2.5rem] border-l-[12px] border-l-red-500 shadow-sm">
                  <h3 className="font-black mb-4 flex items-center gap-3 text-red-600"><i className="fas fa-triangle-exclamation"></i> {language === 'zh' ? '技能差距及提升建议' : 'Gaps & Advice'}</h3>
                  <div className="space-y-6">
                    {fitCheck.gaps.map((gap, i) => (
                      <div key={i} className="space-y-2 pb-4 border-b border-slate-100 last:border-none">
                        <div className="flex items-start gap-2 text-sm font-bold text-slate-900">
                          <i className="fas fa-circle-minus text-red-300 mt-1 text-[10px]"></i>
                          <span>{gap.requirement}</span>
                        </div>
                        <div className="pl-5 space-y-3">
                           <p className="text-[11px] text-slate-400 leading-relaxed italic">{gap.missingEvidence}</p>
                           <div className="bg-blue-600 p-4 rounded-2xl text-white shadow-lg shadow-blue-500/20">
                              <p className="text-[9px] font-black uppercase tracking-[0.2em] mb-2 opacity-80">{language === 'zh' ? '具体落地建议' : 'Action Path'}</p>
                              <p className="text-xs font-bold leading-relaxed">{gap.actionableAdvice}</p>
                           </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            <button onClick={handleProceedToResume} disabled={loading} className="w-full bg-slate-900 text-white py-6 rounded-[2rem] font-black text-2xl hover:bg-slate-800 shadow-2xl transition-all flex items-center justify-center gap-4">
              {loading ? <i className="fas fa-spinner animate-spin"></i> : <i className="fas fa-file-invoice"></i>}
              {language === 'zh' ? '生成针对性简历草拟' : 'Generate Targeted Draft'}
            </button>
          </div>
        )}

        {/* STEP 4/5: DIAGNOSIS & FINAL POLISH */}
        {(currentStep === Step.DIAGNOSIS || currentStep === Step.FINAL_POLISH) && (
          <div className="grid lg:grid-cols-[1fr_420px] gap-12 animate-in fade-in duration-700 items-start">
            <div className="space-y-8">
              <div className="flex items-center justify-between sticky top-[80px] bg-slate-50/90 backdrop-blur-md z-40 py-4 no-print border-b border-slate-200">
                <div className="flex gap-2 bg-white p-1.5 rounded-2xl border shadow-sm">
                  <button onClick={() => window.print()} className="w-10 h-10 flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-50 transition-colors" title="打印/存为 PDF"><i className="fas fa-print"></i></button>
                  <button onClick={exportToDoc} className="w-10 h-10 flex items-center justify-center rounded-xl text-blue-600 hover:bg-slate-50 transition-colors" title="导出 Word"><i className="fas fa-file-word"></i></button>
                  <button onClick={exportToTxt} className="w-10 h-10 flex items-center justify-center rounded-xl text-slate-800 hover:bg-slate-50 transition-colors" title="导出 Markdown"><i className="fas fa-file-lines"></i></button>
                </div>
                {currentStep === Step.DIAGNOSIS && (
                  <button onClick={handleFinalPolish} disabled={loading} className="bg-blue-600 text-white px-8 py-3 rounded-2xl font-black shadow-xl hover:bg-blue-700 transition-all text-sm flex items-center gap-3">
                    {loading ? <i className="fas fa-spinner animate-spin"></i> : <i className="fas fa-wand-magic"></i>}
                    {language === 'zh' ? '最终简历格式润色 (ATS)' : 'Format Polish (ATS)'}
                  </button>
                )}
              </div>
              {resumeData && <ResumePreview data={resumeData} />}
            </div>

            <aside className="space-y-8 h-[calc(100vh-140px)] overflow-y-auto sticky top-28 no-print pr-2 pb-10 custom-scrollbar">
              <div className="bg-white border rounded-[2.5rem] p-10 shadow-sm border-slate-200">
                <h3 className="font-black text-xl mb-8 flex items-center gap-3"><i className="fas fa-clipboard-check"></i> {language === 'zh' ? '针对性优化反馈' : 'Feedback'}</h3>
                {loading && diagnosis.length === 0 ? <div className="text-center py-10"><i className="fas fa-spinner animate-spin text-2xl text-slate-200"></i></div> : (
                  <div className="space-y-6">
                    {diagnosis.length === 0 && currentStep === Step.FINAL_POLISH && (
                       <div className="text-center py-10 space-y-4">
                          <div className="w-20 h-20 bg-green-50 text-green-500 rounded-full flex items-center justify-center mx-auto text-3xl"><i className="fas fa-check-double"></i></div>
                          <p className="font-black text-green-600">{language === 'zh' ? '优化已就绪' : 'Optimization Ready'}</p>
                       </div>
                    )}
                    {diagnosis.map((d, idx) => (
                      <div key={idx} className="bg-slate-50 rounded-3xl p-6 border border-slate-100 hover:shadow-lg transition-all space-y-3">
                        <div className="flex items-center justify-between">
                          <span className={`text-[9px] font-black uppercase tracking-widest px-3 py-1 rounded-full text-white shadow-sm ${d.severity === 'Fatal' ? 'bg-red-500' : d.severity === 'Important' ? 'bg-orange-500' : 'bg-blue-500'}`}>
                            {d.severity}
                          </span>
                        </div>
                        <p className="font-black text-sm text-slate-900 leading-tight">{d.reason}</p>
                        <p className="text-[11px] text-slate-400 font-medium">{d.impact}</p>
                        <div className="bg-blue-50/70 p-4 rounded-2xl border border-blue-100">
                           <div className="text-[9px] font-black uppercase text-blue-600 mb-1 flex items-center gap-1"><i className="fas fa-lightbulb"></i> {language === 'zh' ? '修改建议' : 'Advice'}</div>
                           <p className="text-[11px] font-bold text-blue-900 leading-relaxed">{d.action}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              {currentStep === Step.DIAGNOSIS && (
                <div className="bg-slate-900 text-white rounded-[2.5rem] p-10 shadow-2xl space-y-6">
                  <div>
                    <h3 className="font-black text-lg mb-1">{language === 'zh' ? '补充信息并更新' : 'Update Content'}</h3>
                    <p className="text-slate-500 text-[10px] uppercase font-bold tracking-widest">{language === 'zh' ? '根据以上建议补充更多数据或具体案例' : 'Add details based on feedback'}</p>
                  </div>
                  <textarea className="w-full bg-slate-800 border-none rounded-2xl p-4 text-xs text-white focus:ring-2 focus:ring-blue-500 outline-none min-h-[140px] shadow-inner placeholder:text-slate-600" value={refinementInput} onChange={(e) => setRefinementInput(e.target.value)} placeholder={language === 'zh' ? '例如：补充某项目的具体节省金额，或修正职责描述...' : 'e.g., Add project metrics...'} />
                  <button onClick={handleRefine} disabled={loading || !refinementInput.trim()} className="w-full bg-blue-600 text-white py-4 rounded-2xl font-black text-sm hover:bg-blue-500 transition-all shadow-xl shadow-blue-500/20 active:scale-[0.98]">
                    {loading ? <i className="fas fa-spinner animate-spin"></i> : (language === 'zh' ? '更新并重新生成' : 'Update Draft')}
                  </button>
                </div>
              )}
              <button onClick={() => { if(confirm(language === 'zh' ? "确认重置？所有进度将丢失。" : "Reset all progress?")) setCurrentStep(Step.BRAINSTORM) }} className="w-full py-4 text-slate-300 hover:text-red-400 transition-colors text-[10px] font-black uppercase tracking-widest">
                {language === 'zh' ? '清空所有内容' : 'Clear Everything'}
              </button>
            </aside>
          </div>
        )}
      </main>

      <footer className="bg-white border-t py-10 text-center no-print">
        <p className="text-slate-300 text-xs font-bold uppercase tracking-[0.2em]">Don't Start From JD &bull; Simple & Authentic</p>
      </footer>
    </div>
  );
};

export default App;
