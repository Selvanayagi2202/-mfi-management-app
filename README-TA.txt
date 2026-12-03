MFI Management PWA - முதல் கட்டம்

இந்த ZIP-ல் உள்ளவை:
- Login Screen
- Password Show/Hide
- Supabase Email + Password Authentication இணைப்பு
- user_profiles-ல் இருந்து role வாசித்தல்
- PWA manifest + service worker

இன்னும் செய்ய வேண்டியது:
1. Supabase Dashboard > Project Settings > API (அல்லது Data API) பகுதியில் Project URL மற்றும் Publishable/anon key எடுக்கவும்.
2. app.js-ல் SUPABASE_URL மற்றும் SUPABASE_ANON_KEY இடங்களில் மட்டும் மாற்றவும்.
3. service_role / secret key-ஐ ஒருபோதும் app.js-ல் இட வேண்டாம்.
4. GitHub Pages போன்ற HTTPS hosting-ல் இந்தக் கோப்புகளை வெளியிட வேண்டும்.
5. RLS policies முழுமையாக ஆய்வு செய்து Admin, Cashier, SO test accounts மூலம் அனுமதிகளைச் சோதித்த பிறகே உண்மையான வாடிக்கையாளர் தரவைப் பயன்படுத்தவும்.

குறிப்பு:
இது ஆரம்ப Login/PWA starter மட்டுமே; முழு MFI செயலி அல்லது production-ready security அல்ல.
