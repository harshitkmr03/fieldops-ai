import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  HelpCircle,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  SearchX,
  Send,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'
import { api } from '../services/api'

function PageShell({ icon, badge, title, subtitle, backLabel, children }) {
  const Icon = icon
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
      <Link
        to="/"
        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-ops-border bg-ops-surface px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-ops-cyan/50 hover:text-ops-cyan"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        {backLabel}
      </Link>

      <article className="mt-5 rounded-3xl border border-ops-border bg-ops-surface p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center gap-3 border-b border-ops-border pb-5">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-ops-cyan/15 to-ops-indigo/15 text-ops-cyan ring-1 ring-ops-cyan/20">
            <Icon className="h-5 w-5" />
          </div>
          <div>
            {badge && (
              <span className="inline-block rounded-full border border-ops-border bg-ops-canvas px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                {badge}
              </span>
            )}
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">{title}</h1>
            {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
          </div>
        </div>

        <div className="mt-6 space-y-5 text-sm leading-relaxed text-slate-700">{children}</div>
      </article>
    </div>
  )
}

export function PrivacyPage({ language = 'en' }) {
  const isHi = language === 'hi'
  return (
    <PageShell
      icon={Lock}
      badge={isHi ? 'कानूनी व प्राइवेसी' : 'Legal & Privacy'}
      title={isHi ? 'प्राइवेसी पॉलिसी (Privacy Policy)' : 'Privacy Policy'}
      subtitle={isHi ? 'अंतिम अपडेट: दिसंबर 2026' : 'Last updated: December 2026'}
      backLabel={isHi ? 'होम पर वापस जाएं' : 'Back to Home'}
    >
      <section>
        <h2 className="text-base font-bold text-slate-900">
          {isHi ? '1. हम कौन-सी जानकारी लेते हैं' : '1. Information We Collect'}
        </h2>
        <p className="mt-1.5">
          {isHi
            ? 'आप बिना लॉगिन के मुफ़्त DIY जांच चला सकते हैं। जब आप टेक्नीशियन बुक करते हैं या अकाउंट बनाते हैं, तो हम केवल नाम, ईमेल, सर्विस पता, फ़ोन नंबर, उपकरण की खराबी और ज़रूरी फ़ोटो सेव करते हैं।'
            : 'You can run quick DIY checks without signing in. When you create an account or book a technician, we store only your name, email, service address, optional contact number, appliance fault details, and uploaded photos needed for dispatch and warranty records.'}
        </p>
      </section>
      <section>
        <h2 className="text-base font-bold text-slate-900">
          {isHi ? '2. आपकी जानकारी का उपयोग' : '2. How We Use Your Data'}
        </h2>
        <p className="mt-1.5">
          {isHi
            ? 'आपका डेटा केवल नज़दीकी प्रमाणित Service Pro से जोड़ने, लाइव लोकेशन ट्रैक करने, चैट समन्वय, और PDF वारंटी सर्टिफ़िकेट तैयार करने के लिए उपयोग किया जाता है। हम आपका डेटा तीसरे पक्ष को नहीं बेचते।'
            : 'Your details are used strictly to generate repair guidance, dispatch verified Service Pros within your radius, sync live arrival updates, and issue digital warranty receipts. We never sell personal data to third parties.'}
        </p>
      </section>
      <section>
        <h2 className="text-base font-bold text-slate-900">
          {isHi ? '3. अकाउंट और डेटा नियंत्रण' : '3. Account Controls & Deletion'}
        </h2>
        <p className="mt-1.5">
          {isHi
            ? 'आप लॉगिन के बाद Profile & Preferences से ईमेल/SMS अलर्ट बदल सकते हैं या कभी भी अपना स्टैंडर्ड अकाउंट बंद कर सकते हैं।'
            : 'You can manage Email/SMS alert preferences, verify your email, update your password, or permanently close a standard account anytime from Account & Preferences.'}
        </p>
      </section>
    </PageShell>
  )
}

export function TermsPage({ language = 'en' }) {
  const isHi = language === 'hi'
  return (
    <PageShell
      icon={FileText}
      badge={isHi ? 'सेवा की शर्तें' : 'Terms'}
      title={isHi ? 'सेवा की शर्तें (Terms of Service)' : 'Terms of Service'}
      subtitle={isHi ? 'अंतिम अपडेट: दिसंबर 2026' : 'Last updated: December 2026'}
      backLabel={isHi ? 'होम पर वापस जाएं' : 'Back to Home'}
    >
      <section>
        <h2 className="text-base font-bold text-slate-900">
          {isHi ? '1. प्लेटफ़ॉर्म का दायरा' : '1. Platform Scope'}
        </h2>
        <p className="mt-1.5">
          {isHi
            ? 'FieldOps AI घर के छोटे उपकरणों के सुरक्षित DIY स्टेप्स और प्रमाणित स्थानीय टेक्नीशियन बुकिंग की सुविधा देता है। बिजली, गैस या हाई-वोल्टेज से जुड़ी किसी भी खराबी के लिए हमेशा Pro बुकिंग की सलाह दी जाती है।'
            : 'FieldOps AI provides homeowner-safe DIY troubleshooting guides and connects households with verified local Service Pros. High-voltage, refrigerant, or gas-related faults require qualified technician intervention.'}
        </p>
      </section>
      <section>
        <h2 className="text-base font-bold text-slate-900">
          {isHi ? '2. पारदर्शी विज़िट फ़ीस और बिलिंग' : '2. Upfront Pricing & Invoices'}
        </h2>
        <p className="mt-1.5">
          {isHi
            ? 'हर सर्विस प्रो की विज़िट/निरीक्षण फ़ीस बुकिंग से पहले दिखाई जाती है। मरम्मत पूरी होने पर विज़िट फ़ीस, पार्ट्स और लेबर का अलग-अलग हिसाब PDF वारंटी रसीद में दिया जाता है।'
            : 'Every Service Pro lists an upfront inspection/visiting fee before booking. Upon job completion, an itemized breakdown of visiting fee, parts, and labor is recorded on your digital warranty receipt.'}
        </p>
      </section>
      <section>
        <h2 className="text-base font-bold text-slate-900">
          {isHi ? '3. सेवा वारंटी' : '3. Service Warranty'}
        </h2>
        <p className="mt-1.5">
          {isHi
            ? 'जारी की गई डिजिटल वारंटी अवधि (आमतौर पर 90 दिन) उसी मरम्मत कार्य और बदले गए पार्ट्स पर लागू होती है, और आप वैध तिथि के भीतर 1-टैप वारंटी क्लेम कर सकते हैं।'
            : 'Issued service warranties (typically 90 days) cover the specific work performed and replaced parts under that ticket. You can submit a 1-tap warranty claim directly from your Appliance Vault before expiry.'}
        </p>
      </section>
    </PageShell>
  )
}

export function SafetyDisclaimerPage({ language = 'en' }) {
  const isHi = language === 'hi'
  return (
    <PageShell
      icon={ShieldAlert}
      badge={isHi ? 'सुरक्षा पहले' : 'Safety First'}
      title={isHi ? 'DIY सुरक्षा चेतावनी व अस्वीकरण' : 'DIY Safety & Liability Disclaimer'}
      subtitle={isHi
        ? 'किसी भी उपकरण की जांच शुरू करने से पहले यह पढ़ें'
        : 'Read before inspecting any household appliance'}
      backLabel={isHi ? 'होम पर वापस जाएं' : 'Back to Home'}
    >
      <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-4 text-rose-900">
        <p className="font-bold">
          {isHi ? 'अनिवार्य सुरक्षा नियम (Safety Boundary):' : 'Mandatory Safety Boundary:'}
        </p>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs sm:text-sm">
          <li>
            {isHi
              ? 'कवर, फ़िल्टर या पाइप छूने से पहले हमेशा मेन MCB या पावर प्लग बंद करें।'
              : 'Always switch off the main breaker/MCB or unplug the appliance before touching panels, filters, or hoses.'}
          </li>
          <li>
            {isHi
              ? 'गैस लीक की गंध, जलने की बदबू, चिंगारी, बार-बार ट्रिप होने वाली MCB, या पानी व तार साथ होने पर तुरंत DIY रोक दें।'
              : 'Stop DIY immediately if you smell burning or gas, see sparks/scorch marks, experience repeated MCB trips, or notice water leaking near live wiring.'}
          </li>
          <li>
            {isHi
              ? 'घर मालिकों के लिए DIY केवल बाहरी, बिना औज़ार या सामान्य रखरखाव वाली जांच तक सीमित है—सील की हुई मोटर, कंप्रेसर, रेफ्रिजरेंट या PCB न खोलें।'
              : 'Homeowner DIY steps cover external, non-invasive checks only—never open sealed compressors, refrigerant lines, magnetrons, gas valves, or live PCB assemblies.'}
          </li>
        </ul>
      </div>
      <p>
        {isHi
          ? 'यदि आप किसी स्टेप को लेकर अनिश्चित हैं, तो तुरंत "टेक्नीशियन बुक करें" चुनें। आपके द्वारा आज़माए गए स्टेप्स अपने-आप Pro को भेज दिए जाएंगे।'
          : 'Whenever you feel unsure or uncomfortable with a physical check, stop and book a verified Service Pro—your tried steps and photos are forwarded automatically.'}
      </p>
    </PageShell>
  )
}

export function RefundPolicyPage({ language = 'en' }) {
  const isHi = language === 'hi'
  return (
    <PageShell
      icon={ShieldCheck}
      badge={isHi ? 'रिफंड व रद्दीकरण' : 'Billing & Refunds'}
      title={isHi ? 'रद्दीकरण, विज़िट फ़ीस व रिफंड नीति' : 'Cancellation, Visit Fee & Refund Policy'}
      subtitle={isHi ? 'पारदर्शी और स्पष्ट शर्तें' : 'Clear, customer-friendly cancellation and billing rules'}
      backLabel={isHi ? 'होम पर वापस जाएं' : 'Back to Home'}
    >
      <ul className="list-disc space-y-2.5 pl-5">
        <li>
          <strong>{isHi ? 'DIY से ठीक होने पर:' : 'Free Cancellation Before Pro Arrival:'}</strong>{' '}
          {isHi
            ? 'यदि समस्या DIY से ठीक हो जाती है या आप टेक्नीशियन के काम शुरू करने से पहले रिक्वेस्ट रद्द करते हैं, तो कोई शुल्क नहीं लिया जाता।'
            : 'If your DIY guide resolves the fault or you cancel a request before a technician begins work, there is zero charge—and pre-paid visit fees are refunded automatically.'}
        </li>
        <li>
          <strong>{isHi ? 'तय विज़िट फ़ीस:' : 'Upfront Inspection / Visit Fee:'}</strong>{' '}
          {isHi
            ? 'निरीक्षण शुरू होने के बाद ही दिखाया गया विज़िट शुल्क लागू होता है। यदि आप उसी विज़िट में मरम्मत कराते हैं, तो कुल बिल में स्पष्ट रूप से दिखाया जाता है।'
            : 'The upfront inspection fee shown on the technician card applies once an on-site diagnosis takes place and is transparently itemized on the final receipt.'}
        </li>
        <li>
          <strong>{isHi ? 'वारंटी क्लेम:' : 'Warranty Re-Visit Guarantee:'}</strong>{' '}
          {isHi
            ? 'रसीद की वारंटी अवधि के भीतर वही खराबी दोबारा आने पर 1-टैप वारंटी क्लेम से दोबारा जांच बुक करें।'
            : 'If the same fault recurs within your warranty period, file a 1-tap warranty claim from your Appliance Vault for priority resolution.'}
        </li>
      </ul>
    </PageShell>
  )
}

export function FaqPage({ language = 'en' }) {
  const isHi = language === 'hi'
  const items = isHi
    ? [
        {
          q: 'क्या मुझे DIY जांच देखने के लिए अकाउंट बनाना ज़रूरी है?',
          a: 'नहीं! आप होमपेज पर बिना लॉगिन के उपकरण चुनकर माइक या टैप से तुरंत विज़ुअल और आवाज़ वाला DIY गाइड देख सकते हैं।',
        },
        {
          q: 'अगर Stage 1 और Stage 2 DIY से भी ठीक न हो तो क्या करें?',
          a: 'सीधे "नहीं — टेक्नीशियन बुक करें" पर क्लिक करें। आपने जो स्टेप्स आज़माए हैं और जो फ़ोटो जोड़ी है, वो सीधे नज़दीकी Service Pro को भेज दी जाएगी।',
        },
        {
          q: 'विज़िट फ़ीस और भुगतान कैसे काम करता है?',
          a: 'हर Pro के कार्ड पर विज़िट फ़ीस पहले से लिखी होती है। आप बुकिंग के बाद UPI, कार्ड या "Pay on Visit" चुन सकते हैं और काम पूरा होने पर PDF रसीद डाउनलोड कर सकते हैं।',
        },
        {
          q: 'क्या मैं अपने घर के सभी उपकरण और वारंटी रसीदें सेव रख सकता हूँ?',
          a: 'हाँ! ग्राहक पोर्टल में "My Home Appliances & Warranties" लॉगबुक हर उपकरण का पिछला इतिहास, रखरखाव रिमाइंडर और 1-टैप वारंटी क्लेम सेव रखती है।',
        },
      ]
    : [
        {
          q: 'Do I need an account before trying DIY troubleshooting?',
          a: 'No! You can tap an appliance or speak your issue on the home page and watch the visual & voice DIY guide without signing in.',
        },
        {
          q: 'What if neither Stage 1 nor Stage 2 fixes the issue?',
          a: 'Click "No — Book a Pro (Send Steps Tried)". Your symptoms, photo, and the exact checks you already completed transfer directly into a repair booking.',
        },
        {
          q: 'How do upfront pricing and payments work?',
          a: 'Every technician displays their upfront inspection/visit fee before dispatch. You can pay via UPI, Card, or select Cash on Visit, and receive an itemized PDF warranty receipt.',
        },
        {
          q: 'Where are my past repairs and warranty dates stored?',
          a: 'Inside your customer portal under My Home Appliances & Warranties, along with preventive maintenance tips and 1-tap warranty claim prefill.',
        },
      ]

  return (
    <PageShell
      icon={HelpCircle}
      badge={isHi ? 'मदद केंद्र' : 'Help Center'}
      title={isHi ? 'अक्सर पूछे जाने वाले सवाल (FAQ)' : 'Frequently Asked Questions'}
      subtitle={isHi
        ? 'DIY जांच, सुरक्षा नियम, बुकिंग और वारंटी से जुड़े जवाब'
        : 'Answers about free DIY checks, safety boundaries, upfront pricing, and warranties'}
      backLabel={isHi ? 'होम पर वापस जाएं' : 'Back to Home'}
    >
      <div className="space-y-3">
        {items.map((item) => (
          <div key={item.q} className="rounded-2xl border border-ops-border bg-ops-canvas/70 p-4">
            <h2 className="text-sm font-bold text-slate-900">{item.q}</h2>
            <p className="mt-1.5 text-sm text-slate-600">{item.a}</p>
          </div>
        ))}
      </div>
      <div className="rounded-2xl border border-ops-cyan/30 bg-ops-cyan/5 p-4 text-xs sm:text-sm">
        {isHi ? 'और मदद चाहिए?' : 'Still have a question?'}{' '}
        <Link to="/contact" className="font-bold text-ops-cyan underline underline-offset-2">
          {isHi ? 'सपोर्ट टीम से संपर्क करें' : 'Contact our Support Team'}
        </Link>
      </div>
    </PageShell>
  )
}

export function ContactPage({ language = 'en', onNotify }) {
  const isHi = language === 'hi'
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [topic, setTopic] = useState('Repair Support')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [receiptRef, setReceiptRef] = useState(null)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      const res = await api.submitContact({ name, email, phone, topic, message })
      setReceiptRef(res.referenceCode)
      onNotify?.(res.message || 'Support request submitted!')
      setName('')
      setEmail('')
      setPhone('')
      setMessage('')
    } catch (err) {
      onNotify?.(err.message, 'error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <PageShell
      icon={MessageSquare}
      badge={isHi ? 'सपोर्ट' : 'Support'}
      title={isHi ? 'संपर्क और सहायता केंद्र' : 'Contact & Support'}
      subtitle={isHi
        ? 'बुकिंग, बिलिंग, वारंटी या Pro पार्टनरशिप से जुड़ा कोई भी सवाल भेजें'
        : 'Reach our support team for booking help, warranty claims, billing, or Service Pro onboarding'}
      backLabel={isHi ? 'होम पर वापस जाएं' : 'Back to Home'}
    >
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <div className="space-y-3 rounded-2xl border border-ops-border bg-ops-canvas/70 p-4 text-xs">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <Mail className="h-4 w-4 text-ops-cyan" />
            support@fieldops.ai
          </div>
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <Phone className="h-4 w-4 text-ops-cyan" />
            +91 1800-103-0404 (Demo Helpline)
          </div>
          <p className="text-slate-600">
            {isHi
              ? 'सहायता समय: सुबह 8 बजे से रात 9 बजे तक (तुरंत DIY जांच 24×7 चालू रहती है)।'
              : 'Support hours: 8:00 AM – 9:00 PM IST daily (instant DIY checks remain available 24×7).'}
          </p>
        </div>

        <div className="md:col-span-2">
          {receiptRef ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900">
              <div className="flex items-center gap-2 text-sm font-bold">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                {isHi ? 'आपका संदेश प्राप्त हो गया है!' : 'Message received!'}
              </div>
              <p className="mt-1.5 text-sm">
                {isHi ? 'संदर्भ नंबर:' : 'Reference ID:'}{' '}
                <span className="font-mono font-bold">{receiptRef}</span>
              </p>
              <button
                type="button"
                onClick={() => setReceiptRef(null)}
                className="mt-3 rounded-xl border border-emerald-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                {isHi ? 'एक और संदेश भेजें' : 'Send another inquiry'}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="contact-name" className="mb-1 block text-xs font-medium text-slate-700">
                    {isHi ? 'पूरा नाम' : 'Full name'}
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ananya Gupta"
                    className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-sm text-slate-900 focus:border-ops-cyan focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="contact-email" className="mb-1 block text-xs font-medium text-slate-700">
                    {isHi ? 'ईमेल पता' : 'Email address'}
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-sm text-slate-900 focus:border-ops-cyan focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="contact-phone" className="mb-1 block text-xs font-medium text-slate-700">
                    {isHi ? 'फ़ोन (वैकल्पिक)' : 'Phone (optional)'}
                  </label>
                  <input
                    id="contact-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98XXXXXXXX"
                    className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-sm text-slate-900 focus:border-ops-cyan focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="contact-topic" className="mb-1 block text-xs font-medium text-slate-700">
                    {isHi ? 'विषय' : 'Topic'}
                  </label>
                  <select
                    id="contact-topic"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-sm text-slate-900 focus:border-ops-cyan focus:outline-none"
                  >
                    <option value="Repair Support">{isHi ? 'रिपेयर या बुकिंग मदद' : 'Repair / Booking Support'}</option>
                    <option value="Warranty Claim">{isHi ? 'वारंटी क्लेम मदद' : 'Warranty Claim Help'}</option>
                    <option value="Billing & Refund">{isHi ? 'बिलिंग व रिफंड' : 'Billing & Refunds'}</option>
                    <option value="Service Pro Onboarding">{isHi ? 'टेक्नीशियन जुड़ना चाहते हैं' : 'Join as a Service Pro'}</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="contact-message" className="mb-1 block text-xs font-medium text-slate-700">
                  {isHi ? 'संदेश' : 'How can we help?'}
                </label>
                <textarea
                  id="contact-message"
                  required
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={isHi ? 'अपना सवाल या टिकट नंबर लिखें...' : 'Share your question or ticket ID...'}
                  className="w-full rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 text-sm text-slate-900 focus:border-ops-cyan focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-ops-cyan to-ops-indigo px-5 py-2 text-sm font-bold text-white shadow-ops-glow transition hover:opacity-95 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {submitting
                  ? (isHi ? 'भेजा जा रहा है...' : 'Sending...')
                  : (isHi ? 'संदेश भेजें' : 'Send support request')}
              </button>
            </form>
          )}
        </div>
      </div>
    </PageShell>
  )
}

export function NotFoundPage({ language = 'en' }) {
  const isHi = language === 'hi'
  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center">
      <div className="rounded-3xl border border-ops-border bg-ops-surface p-8 shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-ops-cyan/10 text-ops-cyan">
          <SearchX className="h-7 w-7" />
        </div>
        <p className="mt-4 font-mono text-xs font-bold uppercase tracking-widest text-ops-cyan">404</p>
        <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
          {isHi ? 'यह पेज नहीं मिला' : 'Page not found'}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          {isHi
            ? 'आप जिस लिंक पर आए हैं वह मौजूद नहीं है या हटाया जा चुका है।'
            : 'The page you are looking for does not exist or may have moved.'}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <Link
            to="/"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-ops-cyan to-ops-indigo px-5 py-2 text-xs font-bold text-white shadow-ops-glow"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {isHi ? 'होमपेज पर जाएं' : 'Back to Home'}
          </Link>
          <Link
            to="/faq"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-ops-border bg-ops-canvas px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-ops-elevated"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            {isHi ? 'मदद / FAQ' : 'Help & FAQ'}
          </Link>
        </div>
      </div>
    </div>
  )
}
