// Dedicated Supabase project settings (populate after creating the new project)
export const EXAM_CONFIG = {
  SUPABASE_URL: 'https://vwllrylmwvazedvyakfz.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZ3bGxyeWxtd3ZhemVkdnlha2Z6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI2MjA4MDcsImV4cCI6MjEwODE5NjgwN30.E_a1leoDxFN3vQBJaQVGR3wj-OykD_PmNF3iyuZ0sKA',
  // Automatically runs in local demo mode until SUPABASE_URL is set
  get DEMO_MODE() {
    return !this.SUPABASE_URL || !this.SUPABASE_ANON_KEY;
  }
};

export const DEMO_DATA = {
  exam: {
    id: 'demo-exam-1',
    title: 'امتحان تجريبي — الجبر والخط المستقيم (١ث)',
    grade_level: 'الصف الأول الثانوي',
    duration_minutes: 30,
    open_at: new Date(Date.now() - 3600_000).toISOString(),
    close_at: new Date(Date.now() + 6 * 3600_000).toISOString(),
    is_published: true
  },
  students: [
    {
      id: 'stu-1',
      full_name: 'يوسف محمد علي',
      student_phone: '01012345678',
      guardian_phone: '01098765432',
      pin_code: '1234'
    },
    {
      id: 'stu-2',
      full_name: 'مريم خالد حسن',
      student_phone: '01122334455',
      guardian_phone: '01155443322',
      pin_code: '5678'
    }
  ],
  questions: [
    {
      id: 'q-demo-1',
      order_index: 1,
      question_type: 'mcq',
      prompt_text: 'إذا كان: ٢س − ٣ = ٧، فما قيمة س؟',
      choices: ['٢', '٥', '٤', '١٠'],
      require_photo: false,
      max_points: 2
    },
    {
      id: 'q-demo-2',
      order_index: 2,
      question_type: 'written_steps',
      prompt_text: 'أوجد معادلة المستقيم المار بالنقطتين (١ ، ٢) و (٣ ، ٨) على الصورة ص = م س + جـ، مع كتابة خطوات الحل وتصويرها.',
      answer_template: [
        { type: 'text', val: 'ص =' },
        { type: 'box', id: 'm', placeholder: 'م' },
        { type: 'text', val: 'س +' },
        { type: 'box', id: 'c', placeholder: 'جـ' }
      ],
      require_photo: true,
      max_points: 5
    },
    {
      id: 'q-demo-3',
      order_index: 3,
      question_type: 'written_steps',
      prompt_text: 'حل المعادلة: س² − ٥س + ٦ = ٠ في ح، واكتب الجذرين مع خطوات التحليل في كراستك.',
      answer_template: [
        { type: 'text', val: 'س =' },
        { type: 'box', id: 'r1', placeholder: 'الأول' },
        { type: 'text', val: 'أو' },
        { type: 'box', id: 'r2', placeholder: 'الثاني' }
      ],
      require_photo: true,
      max_points: 5
    }
  ]
};
