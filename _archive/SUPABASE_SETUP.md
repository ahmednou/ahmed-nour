# إعداد ربط Supabase و GitHub Pages لنظام الامتحانات

## ١. إنشاء مشروع Supabase جديد ومستقل
1. افتح [supabase.com](https://supabase.com) وأنشئ مشروعاً جديداً (مثلاً `teacher-exams`) حتى لا يتداخل مع أي مشروع آخر.
2. من **SQL Editor**، الصق محتوى الملف `supabase/migrations/001_exam_system.sql` وشغّله لإنشاء الجداول، سياسات الأمان (RLS)، ومخزن الصور الخاص (`exam-uploads`).
3. أضف بريدك الإلكتروني (حساب Google الذي ستدخل به لوحة المعلم) في جدول السماح:
   ```sql
   insert into public.teacher_allowlist (email) values ('your-email@gmail.com');
   ```

## ٢. تفعيل تسجيل الدخول بحساب Google للمعلم
1. في لوحة Supabase: **Authentication → Providers → Google** → فعّل Google وأضف Client ID و Client Secret من Google Cloud Console.
2. في **Authentication → URL Configuration**، أضف رابط `teacher.html` على GitHub Pages ضمن **Redirect URLs**.

## ٣. إضافة مفاتيح الذكاء الاصطناعي ونشر الـ Edge Functions
نفّذ الأوامر التالية داخل مجلد المشروع بعد تسجيل الدخول في Supabase CLI (`npx supabase login`):

```powershell
npx supabase link --project-ref YOUR_NEW_PROJECT_REF
npx supabase secrets set GEMINI_API_KEY="YOUR_GOOGLE_AI_STUDIO_KEY"
npx supabase secrets set GEMINI_MODEL="gemini-2.5-flash"

npx supabase functions deploy student-auth-start --no-verify-jwt
npx supabase functions deploy student-sync --no-verify-jwt
npx supabase functions deploy student-submit-grade --no-verify-jwt
npx supabase functions deploy teacher-cleanup-photos
```

> **ملاحظة:** يمكنك تغيير `GEMINI_MODEL` لاحقاً إلى `gemini-2.5-pro` من Supabase Secrets إذا أردت تصحيحاً أعمق لخطوات الجبر والهندسة.

## ٤. ربط الموقع بالمشروع الجديد
افتح `assets/exam-config.js` وضع `SUPABASE_URL` و `SUPABASE_ANON_KEY` من **Project Settings → API**، ثم ارفع الملفات على GitHub Pages.
