/* ── PAGE ROUTING ── */
const pageRoutes = {
  home: 'index.html',
  about: 'about.html',
  services: 'services.html',
  testimonials: 'testimonials.html',
  contact: 'contact.html',
  auth: 'auth.html',
  portal: 'portal.html',
  faq: 'legal.html#faq',
  privacy: 'legal.html#privacy',
  terms: 'legal.html#terms',
  refund: 'legal.html#refund'
};

function showPage(id) {
  const route = pageRoutes[id];
  if (!route) return;

  const destination = route.split('#')[0];
  const currentPage = window.location.pathname.split('/').pop() || 'index.html';
  const nav = document.getElementById('mainNav');
  if (nav) nav.classList.remove('open');

  if (currentPage === destination) {
    if (route.includes('#')) window.location.hash = route.split('#')[1];
    else window.scrollTo(0, 0);
    return;
  }
  window.location.href = route;
}

function setActiveNavLink() {
  const currentPage = window.location.pathname.split('/').pop() || 'index.html';
  const pageByFile = {
    'index.html': 'home',
    'about.html': 'about',
    'services.html': 'services',
    'contact.html': 'contact'
  };
  const activePage = pageByFile[currentPage];
  document.querySelectorAll('.nav-link').forEach(link => {
    link.classList.toggle('active', link.dataset.page === activePage);
  });
}

setActiveNavLink();

const serviceCardBackdrop = document.querySelector('.service-card-backdrop');
let activeServiceCard = null;

function closeServiceCard(restoreFocus) {
  if (!activeServiceCard) return;

  const card = activeServiceCard;
  const trigger = card.querySelector('.service-detail-trigger');
  card.classList.remove('is-expanded');
  card.removeAttribute('role');
  card.removeAttribute('aria-modal');
  card.removeAttribute('aria-label');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-label', `View details for ${card.querySelector('.service-detail-heading').textContent.trim()}`);
  serviceCardBackdrop.hidden = true;
  document.body.classList.remove('service-dialog-open');
  activeServiceCard = null;
  if (restoreFocus) trigger.focus();
}

document.querySelectorAll('.service-detail-card').forEach(card => {
  const trigger = card.querySelector('.service-detail-trigger');
  if (!trigger) return;

  const title = card.querySelector('.service-detail-heading').textContent.trim();
  trigger.setAttribute('aria-label', `View details for ${title}`);
  card.addEventListener('click', event => {
    if (!card.classList.contains('is-expanded') && !event.target.closest('.service-detail-trigger')) {
      trigger.click();
    }
  });
  trigger.addEventListener('click', () => {
    if (activeServiceCard === card) {
      closeServiceCard(true);
      return;
    }

    closeServiceCard(false);
    activeServiceCard = card;
    card.classList.add('is-expanded');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-label', title);
    trigger.setAttribute('aria-expanded', 'true');
    trigger.setAttribute('aria-label', `Close details for ${title}`);
    serviceCardBackdrop.hidden = false;
    document.body.classList.add('service-dialog-open');
    trigger.focus();
  });
});

if (serviceCardBackdrop) {
  serviceCardBackdrop.addEventListener('click', () => closeServiceCard(true));
  document.addEventListener('keydown', event => {
    if (!activeServiceCard) return;
    if (event.key === 'Escape') {
      closeServiceCard(true);
    } else if (event.key === 'Tab') {
      event.preventDefault();
      activeServiceCard.querySelector('.service-detail-trigger').focus();
    }
  });
}

const homeCountryCode = document.getElementById('homeContactCountryCode');
if (homeCountryCode) {
  homeCountryCode.addEventListener('change', () => {
    const selectedCountry = homeCountryCode.selectedOptions[0].dataset.country;
    document.querySelectorAll('.home-phone-flag-svg').forEach(flag => {
      flag.classList.toggle('is-active', flag.dataset.country === selectedCountry);
    });
  });
}

async function submitContactForm(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const fields = new FormData(form);
  const countryCode = String(fields.get('countryCode') || '').trim();
  const phoneNumber = String(fields.get('phone') || '').trim();
  const payload = {
    name: String(fields.get('name') || '').trim(),
    email: String(fields.get('email') || '').trim(),
    phone: [countryCode, phoneNumber].filter(Boolean).join(' '),
    service: String(fields.get('service') || '').trim(),
    message: String(fields.get('message') || '').trim(),
    privacyConsent: fields.get('privacyConsent') === 'on',
    source: form.id === 'homeContactForm' ? 'home' : 'contact'
  };
  const submitButton = form.querySelector('button[type="submit"]');
  const originalButtonText = submitButton.textContent;
  submitButton.disabled = true;
  submitButton.textContent = 'Sending...';

  try {
    const response = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error('The server returned an invalid response. Please try again.');
    }
    if (!response.ok) {
      throw new Error(result.error || 'Could not send your message. Please try again.');
    }
    if (!result || result.ok !== true) {
      throw new Error('Your message was not accepted. Please try again.');
    }

    form.reset();
    if (homeCountryCode) homeCountryCode.dispatchEvent(new Event('change'));
    showNotif('Message Sent', "Thank you. We'll be in touch.");
  } catch (error) {
    console.error('Contact form submission failed:', error.message);
    showNotif('Message Not Sent', error.message || 'Please try again.');
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = originalButtonText;
  }
}

/* ── MOBILE NAV ── */
function toggleNav() {
  const nav = document.getElementById('mainNav');
  if (nav) nav.classList.toggle('open');
}

/* ── AUTH TABS ── */
function switchAuth(type, el) {
  document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
  el.classList.add('active');
  document.getElementById('auth-login').style.display = type === 'login' ? 'block' : 'none';
  document.getElementById('auth-signup').style.display = type === 'signup' ? 'block' : 'none';
}

/* ── FAQ TOGGLE ── */
function toggleFaq(el) {
  const item = el.parentElement;
  const isOpen = item.classList.contains('open');
  document.querySelectorAll('.faq-item').forEach(i => i.classList.remove('open'));
  if (!isOpen) item.classList.add('open');
}

/* ── CHATBOT ── */
let chatOpen = false;

function toggleChatbot() {
  chatOpen = !chatOpen;
  const win = document.getElementById('chatbotWindow');
  if (win) win.classList.toggle('open', chatOpen);
}

function chatReply(message) {
  addMessage(message, 'user');
  sendMessageToAssistant(message);
}

function sendChat() {
  const input = document.getElementById('chatInput');
  if (!input) return;
  const text = input.value.trim();
  if (!text) return;
  addMessage(text, 'user');
  input.value = '';
  sendMessageToAssistant(text);
}

function getAssistantReply(message) {
  const text = message.toLowerCase();
  const contactDetails = 'Call +91 9569234976 or email in.mgassociates@gmail.com.';

  if (/\b(human|person|agent|representative|someone)\b/.test(text)) {
    return `You can speak with the MG Associates team directly. ${contactDetails}`;
  }
  if (/\b(tax|taxation|legal|financial|return|accounts?)\b.{0,40}\b(advice|should|pay|owe|calculate|calculation|amount)\b|\b(should|pay|owe|calculate|calculation|amount)\b.{0,40}\b(tax|taxation|legal|financial|return|accounts?)\b/.test(text)) {
    return `I can share general information, but not personal tax, legal, or financial advice. Please contact the team for help with your situation. ${contactDetails}`;
  }
  if (/\b(consult|consultation|appointment|schedule|book|call)\b/.test(text)) {
    return `To ask about a consultation, contact MG Associates by phone or email. ${contactDetails}`;
  }
  if (/\b(services?|tax|taxation|bookkeep|telebook|account\w*|financial|business|setup)\b/.test(text)) {
    return 'MG Associates offers taxation, bookkeeping, accountancy, financial management, and business setup services. Tell me which service you would like to know about, or contact the team for details.';
  }
  if (/\b(contact|phone|email|reach|speak|talk)\b/.test(text)) {
    return `You can contact MG Associates by phone or email. ${contactDetails}`;
  }
  if (/^(hi|hello|hey)\b/.test(text)) {
    return 'Hello! I can help with information about MG Associates services or consultations. What would you like to know?';
  }
  return `I can help with MG Associates services, consultations, or contacting the team. For specific questions, contact the team: ${contactDetails}`;
}

function sendMessageToAssistant(text) {
  addMessage(getAssistantReply(text), 'bot');
  const input = document.getElementById('chatInput');
  if (input) input.focus();
}

function addMessage(text, type) {
  const msgs = document.getElementById('chatMessages');
  if (!msgs) return document.createElement('div');

  const div = document.createElement('div');
  div.className = 'chat-msg ' + type;
  const bubble = document.createElement('div');
  bubble.className = 'chat-bubble';
  bubble.textContent = text;
  const time = new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
  const timestamp = document.createElement('div');
  timestamp.className = 'chat-time';
  timestamp.textContent = time;
  div.append(bubble, timestamp);
  msgs.appendChild(div);
  msgs.scrollTop = msgs.scrollHeight;
  return div;
}

/* ── PORTAL NAV ── */
function portalNav(el, section) {
  document.querySelectorAll('.portal-nav-item').forEach(i => i.classList.remove('active'));
  el.classList.add('active');
  showNotif('Loading', section.charAt(0).toUpperCase() + section.slice(1) + ' section is ready.');
}

/* ── NOTIFICATIONS ── */
function showNotif(title, msg) {
  const notif = document.getElementById('notif');
  document.getElementById('notif-title').textContent = title;
  document.getElementById('notif-msg').textContent = msg;
  notif.classList.add('show');
  setTimeout(() => notif.classList.remove('show'), 3500);
}

/* ── COOKIE BANNER ── */
function dismissCookie() {
  document.getElementById('cookieBanner').style.display = 'none';
}
setTimeout(() => {
  if (!localStorage.getItem('cookieAccepted')) {
    document.getElementById('cookieBanner').classList.add('show');
  }
}, 1500);

/* ── HEADER SCROLL ── */
window.addEventListener('scroll', () => {
  const h = document.getElementById('header');
  if (!h) return;
  if (window.scrollY > 30) {
    h.style.boxShadow = '0 4px 30px rgba(0,0,0,0.2)';
  } else {
    h.style.boxShadow = 'none';
  }
});

/* ── ANIMATE ON SCROLL ── */
const observer = new IntersectionObserver((entries) => {
  entries.forEach(e => {
    if (e.isIntersecting) {
      e.target.style.opacity = '1';
      e.target.style.transform = 'translateY(0)';
    }
  });
}, { threshold: 0.1 });

document.querySelectorAll('.service-card, .testimonial-card, .kpi-card').forEach(el => {
  el.style.opacity = '0';
  el.style.transform = 'translateY(24px)';
  el.style.transition = 'opacity 0.5s ease, transform 0.5s ease';
  observer.observe(el);
});
