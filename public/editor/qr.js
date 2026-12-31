/**
 * Générateur de QR code en direct (X5.3) — 100 % navigateur.
 * Interface visuelle dédiée pour l'outil `qr-generate`. AUCUN fichier d'entrée :
 * l'éditeur s'ouvre directement, plein écran (chrome `.ed-root` comme image.js / overlay.js).
 *
 * Panneau de contrôles à gauche (type de contenu + style + logo) · aperçu en direct à droite.
 * Le QR est (re)rendu à chaque changement sur un <canvas>. Le logo central est composé via canvas
 * (petit fond blanc) et impose une correction d'erreur H. Export PNG (+ SVG). Librairie auto-hébergée
 * `/vendor/qr/qrcode.min.js` (paquet npm `qrcode`, bundlé) — aucun CDN, aucun envoi réseau.
 */

const elx = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const svg = (p, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const IC = {
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>', 20),
  lock: svg('<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', 15),
  save: svg('<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>', 20),
  img: svg('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>', 16),
};

// ── i18n autonome (fr par défaut + en/es/ar/zh/tr) — toutes les chaînes de l'habillage ──
const STR_FR = {
  title: 'Générateur de QR code', subtitle: 'QR code', close: 'Fermer', download: 'Télécharger',
  privacy: '100 % dans votre navigateur — rien n’est envoyé', error: 'Impossible de générer ce QR code.',
  tooLong: 'Contenu trop long pour un QR code — raccourcissez-le.',
  // types
  type: 'Type de contenu',
  tText: 'Texte / URL', tWifi: 'Wi-Fi', tVcard: 'Carte de visite', tEmail: 'E-mail', tSms: 'SMS', tPhone: 'Téléphone',
  // champs
  text: 'Texte ou URL', textPh: 'https://pourlepeuple.fr',
  ssid: 'Nom du réseau (SSID)', ssidPh: 'MonWiFi', password: 'Mot de passe', passwordPh: 'motdepasse',
  encryption: 'Chiffrement', encWpa: 'WPA/WPA2', encWep: 'WEP', encNone: 'Aucun (ouvert)', hidden: 'Réseau masqué',
  name: 'Nom complet', namePh: 'Marie Dupont', phone: 'Téléphone', phonePh: '+33 6 12 34 56 78',
  email: 'E-mail', emailPh: 'marie@exemple.fr', org: 'Organisation', orgPh: 'Société',
  to: 'Destinataire', toPh: 'contact@exemple.fr', subject: 'Objet', subjectPh: 'Bonjour', body: 'Message', bodyPh: 'Votre message…',
  smsNumber: 'Numéro', smsNumberPh: '+33 6 12 34 56 78', smsMessage: 'Message (optionnel)', smsMessagePh: 'Votre message…',
  phoneNumber: 'Numéro de téléphone', phoneNumberPh: '+33 6 12 34 56 78',
  // style
  style: 'Apparence', fg: 'Couleur des modules', bg: 'Couleur de fond',
  ecc: 'Correction d’erreur', eccL: 'Faible (L · 7 %)', eccM: 'Moyenne (M · 15 %)', eccQ: 'Élevée (Q · 25 %)', eccH: 'Maximale (H · 30 %)',
  size: 'Taille', margin: 'Marge (zone calme)',
  logo: 'Logo central', logoAdd: 'Ajouter un logo', logoRemove: 'Retirer le logo', logoHint: 'La correction d’erreur passe à « Maximale » pour rester lisible.',
  png: 'PNG', svg: 'SVG', empty: 'Saisissez un contenu pour générer le QR code.',
};
const QR_I18N = {
  en: {
    title: 'QR code generator', subtitle: 'QR code', close: 'Close', download: 'Download',
    privacy: '100% in your browser — nothing is uploaded', error: 'Could not generate this QR code.',
    tooLong: 'Content too long for a QR code — shorten it.',
    type: 'Content type', tText: 'Text / URL', tWifi: 'Wi-Fi', tVcard: 'Business card', tEmail: 'Email', tSms: 'SMS', tPhone: 'Phone',
    text: 'Text or URL', textPh: 'https://pourlepeuple.fr',
    ssid: 'Network name (SSID)', ssidPh: 'MyWiFi', password: 'Password', passwordPh: 'password',
    encryption: 'Encryption', encWpa: 'WPA/WPA2', encWep: 'WEP', encNone: 'None (open)', hidden: 'Hidden network',
    name: 'Full name', namePh: 'Jane Doe', phone: 'Phone', phonePh: '+1 555 123 4567',
    email: 'Email', emailPh: 'jane@example.com', org: 'Organization', orgPh: 'Company',
    to: 'Recipient', toPh: 'contact@example.com', subject: 'Subject', subjectPh: 'Hello', body: 'Message', bodyPh: 'Your message…',
    smsNumber: 'Number', smsNumberPh: '+1 555 123 4567', smsMessage: 'Message (optional)', smsMessagePh: 'Your message…',
    phoneNumber: 'Phone number', phoneNumberPh: '+1 555 123 4567',
    style: 'Appearance', fg: 'Module color', bg: 'Background color',
    ecc: 'Error correction', eccL: 'Low (L · 7%)', eccM: 'Medium (M · 15%)', eccQ: 'High (Q · 25%)', eccH: 'Highest (H · 30%)',
    size: 'Size', margin: 'Margin (quiet zone)',
    logo: 'Center logo', logoAdd: 'Add a logo', logoRemove: 'Remove logo', logoHint: 'Error correction is set to “Highest” to stay scannable.',
    png: 'PNG', svg: 'SVG', empty: 'Enter some content to generate the QR code.',
  },
  es: {
    title: 'Generador de códigos QR', subtitle: 'Código QR', close: 'Cerrar', download: 'Descargar',
    privacy: '100 % en tu navegador — no se envía nada', error: 'No se pudo generar este código QR.',
    tooLong: 'Contenido demasiado largo para un código QR — acórtalo.',
    type: 'Tipo de contenido', tText: 'Texto / URL', tWifi: 'Wi-Fi', tVcard: 'Tarjeta de visita', tEmail: 'Correo', tSms: 'SMS', tPhone: 'Teléfono',
    text: 'Texto o URL', textPh: 'https://pourlepeuple.fr',
    ssid: 'Nombre de la red (SSID)', ssidPh: 'MiWiFi', password: 'Contraseña', passwordPh: 'contraseña',
    encryption: 'Cifrado', encWpa: 'WPA/WPA2', encWep: 'WEP', encNone: 'Ninguno (abierta)', hidden: 'Red oculta',
    name: 'Nombre completo', namePh: 'María Pérez', phone: 'Teléfono', phonePh: '+34 612 34 56 78',
    email: 'Correo', emailPh: 'maria@ejemplo.es', org: 'Organización', orgPh: 'Empresa',
    to: 'Destinatario', toPh: 'contacto@ejemplo.es', subject: 'Asunto', subjectPh: 'Hola', body: 'Mensaje', bodyPh: 'Tu mensaje…',
    smsNumber: 'Número', smsNumberPh: '+34 612 34 56 78', smsMessage: 'Mensaje (opcional)', smsMessagePh: 'Tu mensaje…',
    phoneNumber: 'Número de teléfono', phoneNumberPh: '+34 612 34 56 78',
    style: 'Apariencia', fg: 'Color de los módulos', bg: 'Color de fondo',
    ecc: 'Corrección de errores', eccL: 'Baja (L · 7 %)', eccM: 'Media (M · 15 %)', eccQ: 'Alta (Q · 25 %)', eccH: 'Máxima (H · 30 %)',
    size: 'Tamaño', margin: 'Margen (zona de silencio)',
    logo: 'Logo central', logoAdd: 'Añadir un logo', logoRemove: 'Quitar el logo', logoHint: 'La corrección de errores se ajusta a «Máxima» para que siga siendo legible.',
    png: 'PNG', svg: 'SVG', empty: 'Introduce un contenido para generar el código QR.',
  },
  ar: {
    title: 'مولّد رمز QR', subtitle: 'رمز QR', close: 'إغلاق', download: 'تنزيل',
    privacy: '100% في متصفحك — لا يتم إرسال أي شيء', error: 'تعذّر إنشاء رمز QR هذا.',
    tooLong: 'المحتوى طويل جدًا لرمز QR — اختصره.',
    type: 'نوع المحتوى', tText: 'نص / رابط', tWifi: 'واي فاي', tVcard: 'بطاقة عمل', tEmail: 'بريد إلكتروني', tSms: 'رسالة نصية', tPhone: 'هاتف',
    text: 'نص أو رابط', textPh: 'https://pourlepeuple.fr',
    ssid: 'اسم الشبكة (SSID)', ssidPh: 'شبكتي', password: 'كلمة المرور', passwordPh: 'كلمة المرور',
    encryption: 'التشفير', encWpa: 'WPA/WPA2', encWep: 'WEP', encNone: 'بدون (مفتوحة)', hidden: 'شبكة مخفية',
    name: 'الاسم الكامل', namePh: 'سارة أحمد', phone: 'الهاتف', phonePh: '+966 5x xxx xxxx',
    email: 'البريد الإلكتروني', emailPh: 'sara@example.com', org: 'المؤسسة', orgPh: 'الشركة',
    to: 'المستلِم', toPh: 'contact@example.com', subject: 'الموضوع', subjectPh: 'مرحبًا', body: 'الرسالة', bodyPh: 'رسالتك…',
    smsNumber: 'الرقم', smsNumberPh: '+966 5x xxx xxxx', smsMessage: 'الرسالة (اختياري)', smsMessagePh: 'رسالتك…',
    phoneNumber: 'رقم الهاتف', phoneNumberPh: '+966 5x xxx xxxx',
    style: 'المظهر', fg: 'لون الوحدات', bg: 'لون الخلفية',
    ecc: 'تصحيح الأخطاء', eccL: 'منخفض (L · 7%)', eccM: 'متوسط (M · 15%)', eccQ: 'مرتفع (Q · 25%)', eccH: 'الأقصى (H · 30%)',
    size: 'الحجم', margin: 'الهامش (المنطقة الهادئة)',
    logo: 'شعار في المنتصف', logoAdd: 'إضافة شعار', logoRemove: 'إزالة الشعار', logoHint: 'يُضبط تصحيح الأخطاء على «الأقصى» ليبقى قابلًا للمسح.',
    png: 'PNG', svg: 'SVG', empty: 'أدخِل محتوى لإنشاء رمز QR.',
  },
  zh: {
    title: '二维码生成器', subtitle: '二维码', close: '关闭', download: '下载',
    privacy: '100% 在您的浏览器中完成 — 不上传任何内容', error: '无法生成此二维码。',
    tooLong: '内容过长，无法生成二维码 — 请缩短。',
    type: '内容类型', tText: '文本 / 网址', tWifi: 'Wi-Fi', tVcard: '名片', tEmail: '电子邮件', tSms: '短信', tPhone: '电话',
    text: '文本或网址', textPh: 'https://pourlepeuple.fr',
    ssid: '网络名称 (SSID)', ssidPh: '我的WiFi', password: '密码', passwordPh: '密码',
    encryption: '加密', encWpa: 'WPA/WPA2', encWep: 'WEP', encNone: '无（开放）', hidden: '隐藏网络',
    name: '全名', namePh: '张三', phone: '电话', phonePh: '+86 138 0000 0000',
    email: '电子邮件', emailPh: 'zhangsan@example.com', org: '组织', orgPh: '公司',
    to: '收件人', toPh: 'contact@example.com', subject: '主题', subjectPh: '你好', body: '内容', bodyPh: '您的消息…',
    smsNumber: '号码', smsNumberPh: '+86 138 0000 0000', smsMessage: '消息（可选）', smsMessagePh: '您的消息…',
    phoneNumber: '电话号码', phoneNumberPh: '+86 138 0000 0000',
    style: '外观', fg: '模块颜色', bg: '背景颜色',
    ecc: '纠错级别', eccL: '低 (L · 7%)', eccM: '中 (M · 15%)', eccQ: '高 (Q · 25%)', eccH: '最高 (H · 30%)',
    size: '尺寸', margin: '边距（静区）',
    logo: '中心徽标', logoAdd: '添加徽标', logoRemove: '移除徽标', logoHint: '纠错级别设为“最高”以保持可扫描。',
    png: 'PNG', svg: 'SVG', empty: '请输入内容以生成二维码。',
  },
  tr: {
    title: 'QR kod oluşturucu', subtitle: 'QR kod', close: 'Kapat', download: 'İndir',
    privacy: '%100 tarayıcınızda — hiçbir şey gönderilmez', error: 'Bu QR kodu oluşturulamadı.',
    tooLong: 'İçerik bir QR kodu için çok uzun — kısaltın.',
    type: 'İçerik türü', tText: 'Metin / URL', tWifi: 'Wi-Fi', tVcard: 'Kartvizit', tEmail: 'E-posta', tSms: 'SMS', tPhone: 'Telefon',
    text: 'Metin veya URL', textPh: 'https://pourlepeuple.fr',
    ssid: 'Ağ adı (SSID)', ssidPh: 'BenimWiFi', password: 'Parola', passwordPh: 'parola',
    encryption: 'Şifreleme', encWpa: 'WPA/WPA2', encWep: 'WEP', encNone: 'Yok (açık)', hidden: 'Gizli ağ',
    name: 'Ad soyad', namePh: 'Ayşe Yılmaz', phone: 'Telefon', phonePh: '+90 5xx xxx xx xx',
    email: 'E-posta', emailPh: 'ayse@ornek.com', org: 'Kuruluş', orgPh: 'Şirket',
    to: 'Alıcı', toPh: 'iletisim@ornek.com', subject: 'Konu', subjectPh: 'Merhaba', body: 'Mesaj', bodyPh: 'Mesajınız…',
    smsNumber: 'Numara', smsNumberPh: '+90 5xx xxx xx xx', smsMessage: 'Mesaj (isteğe bağlı)', smsMessagePh: 'Mesajınız…',
    phoneNumber: 'Telefon numarası', phoneNumberPh: '+90 5xx xxx xx xx',
    style: 'Görünüm', fg: 'Modül rengi', bg: 'Arka plan rengi',
    ecc: 'Hata düzeltme', eccL: 'Düşük (L · %7)', eccM: 'Orta (M · %15)', eccQ: 'Yüksek (Q · %25)', eccH: 'En yüksek (H · %30)',
    size: 'Boyut', margin: 'Kenar boşluğu (sessiz alan)',
    logo: 'Ortadaki logo', logoAdd: 'Logo ekle', logoRemove: 'Logoyu kaldır', logoHint: 'Taranabilir kalması için hata düzeltme “En yüksek” olarak ayarlanır.',
    png: 'PNG', svg: 'SVG', empty: 'QR kodu oluşturmak için bir içerik girin.',
  },
};

// Charge la librairie QR auto-hébergée une seule fois (injectée à la demande, pas de CDN).
let qrLibPromise = null;
function loadQrLib() {
  if (window.QRCode) return Promise.resolve(window.QRCode);
  if (qrLibPromise) return qrLibPromise;
  qrLibPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = '/vendor/qr/qrcode.min.js';
    s.onload = () => resolve(window.QRCode);
    s.onerror = () => reject(new Error('qr-lib'));
    document.head.appendChild(s);
  });
  return qrLibPromise;
}

// Échappe les caractères réservés du format Wi-Fi / MeCard (\ ; , : ").
const escQr = (s) => String(s == null ? '' : s).replace(/([\\;,:"])/g, '\\$1');
const escVcard = (s) => String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

// Construit la charge utile encodée selon le type de contenu.
function buildPayload(type, d) {
  if (type === 'wifi') {
    if (!d.ssid) return '';
    const enc = d.encryption === 'none' ? 'nopass' : (d.encryption || 'WPA');
    let p = `WIFI:T:${enc};S:${escQr(d.ssid)};`;
    if (enc !== 'nopass') p += `P:${escQr(d.password)};`;
    if (d.hidden) p += 'H:true;';
    return p + ';';
  }
  if (type === 'vcard') {
    if (!(d.name || d.phone || d.email || d.org)) return '';
    const lines = ['BEGIN:VCARD', 'VERSION:3.0'];
    if (d.name) { lines.push('N:' + escVcard(d.name)); lines.push('FN:' + escVcard(d.name)); }
    if (d.org) lines.push('ORG:' + escVcard(d.org));
    if (d.phone) lines.push('TEL;TYPE=CELL:' + escVcard(d.phone));
    if (d.email) lines.push('EMAIL:' + escVcard(d.email));
    lines.push('END:VCARD');
    return lines.join('\n');
  }
  if (type === 'email') {
    if (!d.to) return '';
    const qs = [];
    if (d.subject) qs.push('subject=' + encodeURIComponent(d.subject));
    if (d.body) qs.push('body=' + encodeURIComponent(d.body));
    return 'mailto:' + d.to + (qs.length ? '?' + qs.join('&') : '');
  }
  if (type === 'sms') {
    if (!d.smsNumber) return '';
    const num = String(d.smsNumber).replace(/[^\d+]/g, '');
    return 'SMSTO:' + num + (d.smsMessage ? ':' + d.smsMessage : '');
  }
  if (type === 'phone') {
    if (!d.phoneNumber) return '';
    return 'tel:' + String(d.phoneNumber).replace(/[^\d+]/g, '');
  }
  return d.text || ''; // text/URL
}

export async function mountQr(opts = {}) {
  const T = Object.assign({}, STR_FR, QR_I18N[opts.locale] || {});

  const root = elx('div', 'ed-root qr-root'); if (opts.rtl) root.dir = 'rtl';
  const field = (label, inner, extraCls) => `<label class="ov-field${extraCls ? ' ' + extraCls : ''}"><span>${label}</span>${inner}</label>`;
  const tabBtn = (id, label) => `<button class="qr-tab" data-type="${id}" type="button">${label}</button>`;

  root.innerHTML = `
    <header class="ed-bar">
      <div class="ed-bar-l">
        <button class="ed-btn ed-close" title="${T.close}">${IC.close}</button>
        <span class="ed-title"><strong>${T.title}</strong><span class="ed-sub">${T.subtitle}</span></span>
      </div>
      <div class="ed-bar-r">
        <span class="ed-privacy">${IC.lock}<span>${T.privacy}</span></span>
        <button class="ed-btn ed-save qr-save" title="${T.download}">${IC.save}<span>${T.download}</span></button>
      </div>
    </header>
    <div class="ed-body qr-body">
      <aside class="ov-panel qr-panel">
        <div class="qr-section">
          <span class="qr-legend">${T.type}</span>
          <div class="qr-tabs">
            ${tabBtn('text', T.tText)}${tabBtn('wifi', T.tWifi)}${tabBtn('vcard', T.tVcard)}
            ${tabBtn('email', T.tEmail)}${tabBtn('sms', T.tSms)}${tabBtn('phone', T.tPhone)}
          </div>
        </div>
        <div class="qr-section qr-fields" data-fields>
          <!-- champs injectés selon le type -->
        </div>
        <div class="qr-section">
          <span class="qr-legend">${T.style}</span>
          <div class="qr-grid2">
            ${field(T.fg, `<input class="ov-in ov-color" data-s="fg" type="color" value="#17130e"/>`)}
            ${field(T.bg, `<input class="ov-in ov-color" data-s="bg" type="color" value="#ffffff"/>`)}
          </div>
          ${field(T.ecc, `<select class="ov-in" data-s="ecc">
            <option value="L">${T.eccL}</option>
            <option value="M" selected>${T.eccM}</option>
            <option value="Q">${T.eccQ}</option>
            <option value="H">${T.eccH}</option>
          </select>`)}
          ${field(T.size + ' : <span data-rv="size">512</span> px', `<input class="ov-in" data-s="size" type="range" min="128" max="1024" step="32" value="512"/>`)}
          ${field(T.margin + ' : <span data-rv="margin">2</span>', `<input class="ov-in" data-s="margin" type="range" min="0" max="8" step="1" value="2"/>`)}
        </div>
        <div class="qr-section">
          <span class="qr-legend">${T.logo}</span>
          <div class="qr-logo-row">
            <button class="qr-logobtn" type="button" data-logo-add>${IC.img}<span>${T.logoAdd}</span></button>
            <button class="qr-logobtn qr-logobtn-rm" type="button" data-logo-rm hidden>${T.logoRemove}</button>
            <input type="file" accept="image/*" class="qr-logo-input" hidden />
          </div>
          <p class="qr-logo-hint" data-logo-hint hidden>${T.logoHint}</p>
        </div>
      </aside>
      <main class="ed-stage qr-stage">
        <div class="qr-preview">
          <canvas class="qr-cv"></canvas>
          <p class="qr-empty" data-empty>${T.empty}</p>
        </div>
      </main>
    </div>
    <div class="ed-loading"><div class="ed-spin"></div></div>`;
  document.body.appendChild(root);
  const prevOv = document.body.style.overflow; document.body.style.overflow = 'hidden';
  const $ = (s) => root.querySelector(s);
  const fieldsEl = $('[data-fields]'), cv = $('.qr-cv'), emptyEl = $('[data-empty]'), loadingEl = $('.ed-loading');
  const previewEl = $('.qr-preview'), saveBtn = $('.qr-save');
  const logoInput = $('.qr-logo-input'), logoHintEl = $('[data-logo-hint]'), logoRmBtn = $('[data-logo-rm]');

  // État
  const state = {
    type: 'text',
    data: { text: 'https://pourlepeuple.fr', encryption: 'WPA', hidden: false },
    style: { fg: '#17130e', bg: '#ffffff', ecc: 'M', size: 512, margin: 2 },
    logo: null, // HTMLImageElement
    userEcc: 'M', // niveau choisi (restauré quand le logo est retiré)
  };

  function destroy() { document.body.style.overflow = prevOv; root.remove(); window.removeEventListener('keydown', onKey); }
  function onKey(e) {
    const tag = (e.target.tagName || '').toLowerCase();
    if ((tag === 'input' || tag === 'textarea' || tag === 'select') && e.key !== 'Escape') return;
    if (e.key === 'Escape') destroy();
  }
  window.addEventListener('keydown', onKey);
  $('.ed-close').onclick = destroy;

  // ── Champs par type ──
  const FIELD_SETS = {
    text: () => field(T.text, `<textarea class="ov-in qr-area" data-d="text" rows="3" placeholder="${T.textPh}">${escapeAttr(state.data.text || '')}</textarea>`, 'qr-wide'),
    wifi: () =>
      field(T.ssid, `<input class="ov-in" data-d="ssid" type="text" value="${escapeAttr(state.data.ssid || '')}" placeholder="${T.ssidPh}"/>`) +
      field(T.password, `<input class="ov-in" data-d="password" type="text" autocomplete="off" value="${escapeAttr(state.data.password || '')}" placeholder="${T.passwordPh}"/>`) +
      field(T.encryption, `<select class="ov-in" data-d="encryption">
        <option value="WPA"${state.data.encryption === 'WPA' ? ' selected' : ''}>${T.encWpa}</option>
        <option value="WEP"${state.data.encryption === 'WEP' ? ' selected' : ''}>${T.encWep}</option>
        <option value="none"${state.data.encryption === 'none' ? ' selected' : ''}>${T.encNone}</option>
      </select>`) +
      `<label class="ov-check"><input type="checkbox" data-d="hidden"${state.data.hidden ? ' checked' : ''}/> ${T.hidden}</label>`,
    vcard: () =>
      field(T.name, `<input class="ov-in" data-d="name" type="text" value="${escapeAttr(state.data.name || '')}" placeholder="${T.namePh}"/>`) +
      field(T.phone, `<input class="ov-in" data-d="phone" type="text" value="${escapeAttr(state.data.phone || '')}" placeholder="${T.phonePh}"/>`) +
      field(T.email, `<input class="ov-in" data-d="email" type="text" value="${escapeAttr(state.data.email || '')}" placeholder="${T.emailPh}"/>`) +
      field(T.org, `<input class="ov-in" data-d="org" type="text" value="${escapeAttr(state.data.org || '')}" placeholder="${T.orgPh}"/>`),
    email: () =>
      field(T.to, `<input class="ov-in" data-d="to" type="text" value="${escapeAttr(state.data.to || '')}" placeholder="${T.toPh}"/>`) +
      field(T.subject, `<input class="ov-in" data-d="subject" type="text" value="${escapeAttr(state.data.subject || '')}" placeholder="${T.subjectPh}"/>`) +
      field(T.body, `<textarea class="ov-in qr-area" data-d="body" rows="2" placeholder="${T.bodyPh}">${escapeAttr(state.data.body || '')}</textarea>`, 'qr-wide'),
    sms: () =>
      field(T.smsNumber, `<input class="ov-in" data-d="smsNumber" type="text" value="${escapeAttr(state.data.smsNumber || '')}" placeholder="${T.smsNumberPh}"/>`) +
      field(T.smsMessage, `<textarea class="ov-in qr-area" data-d="smsMessage" rows="2" placeholder="${T.smsMessagePh}">${escapeAttr(state.data.smsMessage || '')}</textarea>`, 'qr-wide'),
    phone: () =>
      field(T.phoneNumber, `<input class="ov-in" data-d="phoneNumber" type="text" value="${escapeAttr(state.data.phoneNumber || '')}" placeholder="${T.phoneNumberPh}"/>`),
  };
  function escapeAttr(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  function renderFields() {
    fieldsEl.innerHTML = (FIELD_SETS[state.type] || FIELD_SETS.text)();
    fieldsEl.className = 'qr-section qr-fields ' + (state.type === 'wifi' || state.type === 'vcard' || state.type === 'email' ? 'qr-grid2' : '');
  }
  function setType(type) {
    state.type = type;
    root.querySelectorAll('.qr-tab').forEach((b) => b.classList.toggle('is-active', b.dataset.type === type));
    renderFields();
    render();
  }

  // ── Rendu live ──
  let raf = 0;
  function scheduleRender() { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; render(); }); }

  async function render() {
    const QR = window.QRCode; if (!QR) return;
    const payload = buildPayload(state.type, state.data);
    const has = !!String(payload).trim();
    emptyEl.hidden = has;
    cv.style.display = has ? 'block' : 'none';
    saveBtn.disabled = !has;
    if (!has) return;

    // Le logo impose la correction d'erreur H (sinon le niveau choisi par l'utilisateur).
    const ecc = state.logo ? 'H' : state.userEcc;
    const size = state.style.size;
    try {
      await QR.toCanvas(cv, payload, {
        errorCorrectionLevel: ecc,
        margin: state.style.margin,
        width: size,
        color: { dark: state.style.fg, light: state.style.bg },
      });
    } catch (e) {
      // Trop de données pour la version max → message discret, on garde l'aperçu précédent.
      emptyEl.hidden = false; emptyEl.textContent = T.tooLong; cv.style.display = 'none'; saveBtn.disabled = true;
      return;
    }
    emptyEl.textContent = T.empty;
    if (state.logo) drawLogo(cv);
  }

  // Compose le logo au centre avec une petite pastille blanche (lisibilité).
  function drawLogo(canvas) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const box = Math.round(W * 0.22);       // côté de la zone logo (~22 % du QR)
    const pad = Math.round(box * 0.12);      // marge blanche autour
    const x = Math.round((W - box) / 2), y = Math.round((W - box) / 2);
    ctx.fillStyle = '#ffffff';
    const r = Math.round(box * 0.14);
    roundRect(ctx, x - pad, y - pad, box + pad * 2, box + pad * 2, r);
    ctx.fill();
    // Ajuste le logo dans la boîte en conservant le ratio.
    const im = state.logo, ratio = Math.min(box / im.naturalWidth, box / im.naturalHeight);
    const dw = im.naturalWidth * ratio, dh = im.naturalHeight * ratio;
    ctx.drawImage(im, x + (box - dw) / 2, y + (box - dh) / 2, dw, dh);
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // ── Contrôles (délégation) ──
  $('.qr-tabs').addEventListener('click', (e) => { const b = e.target.closest('.qr-tab'); if (b) setType(b.dataset.type); });

  fieldsEl.addEventListener('input', (e) => {
    const el = e.target.closest('[data-d]'); if (!el) return;
    state.data[el.dataset.d] = el.type === 'checkbox' ? el.checked : el.value;
    scheduleRender();
  });
  fieldsEl.addEventListener('change', (e) => {
    const el = e.target.closest('[data-d]'); if (el && (el.tagName === 'SELECT' || el.type === 'checkbox')) {
      state.data[el.dataset.d] = el.type === 'checkbox' ? el.checked : el.value; render();
    }
  });

  $('.qr-panel').addEventListener('input', (e) => {
    const el = e.target.closest('[data-s]'); if (!el) return;
    const k = el.dataset.s;
    const v = el.type === 'range' ? parseInt(el.value, 10) : el.value;
    state.style[k] = v;
    if (k === 'ecc') state.userEcc = v;
    const rv = root.querySelector(`[data-rv="${k}"]`); if (rv) rv.textContent = v;
    scheduleRender();
  });
  $('.qr-panel').addEventListener('change', (e) => { const el = e.target.closest('[data-s]'); if (el && el.tagName === 'SELECT') { state.style[el.dataset.s] = el.value; state.userEcc = el.value; render(); } });

  // ── Logo ──
  $('[data-logo-add]').onclick = () => logoInput.click();
  logoInput.onchange = () => {
    const f = logoInput.files && logoInput.files[0]; if (!f) return;
    const url = URL.createObjectURL(f);
    const im = new Image();
    im.onload = () => {
      state.logo = im; URL.revokeObjectURL(url);
      logoHintEl.hidden = false; logoRmBtn.hidden = false;
      render();
    };
    im.onerror = () => { URL.revokeObjectURL(url); };
    im.src = url;
  };
  logoRmBtn.onclick = () => {
    state.logo = null; logoInput.value = '';
    logoHintEl.hidden = true; logoRmBtn.hidden = true;
    render();
  };

  // ── Export ──
  let exporting = false;
  saveBtn.onclick = async () => {
    if (exporting || saveBtn.disabled) return; exporting = true; saveBtn.disabled = true;
    try {
      const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
      triggerDownload(blob, 'qr-code.png');
    } catch (e) { console.error('qr export', e); alert(T.error); }
    finally { exporting = false; saveBtn.disabled = false; }
  };

  // Bouton secondaire SVG (export vectoriel — sans logo, le SVG natif de la lib n'en intègre pas).
  const svgBtn = elx('button', 'ed-btn qr-svg', T.svg); svgBtn.title = 'SVG';
  saveBtn.parentNode.insertBefore(svgBtn, saveBtn);
  svgBtn.onclick = async () => {
    const QR = window.QRCode; if (!QR) return;
    const payload = buildPayload(state.type, state.data); if (!String(payload).trim()) return;
    try {
      const str = await QR.toString(payload, {
        type: 'svg', errorCorrectionLevel: state.logo ? 'H' : state.userEcc,
        margin: state.style.margin, color: { dark: state.style.fg, light: state.style.bg },
      });
      triggerDownload(new Blob([str], { type: 'image/svg+xml' }), 'qr-code.svg');
    } catch (e) { alert(T.error); }
  };

  function triggerDownload(blob, name) {
    const url = URL.createObjectURL(blob); const a = elx('a'); a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  // ── Démarrage : charge la lib, montre l'UI, premier rendu ──
  try { await loadQrLib(); }
  catch (e) { loadingEl.innerHTML = `<p class="ed-err">${T.error}</p>`; previewEl.style.display = 'none'; return { destroy }; }

  setType('text');
  loadingEl.remove();
  // focus le premier champ pour la saisie immédiate
  const first = fieldsEl.querySelector('input,textarea'); if (first) first.focus();
  return { destroy };
}
