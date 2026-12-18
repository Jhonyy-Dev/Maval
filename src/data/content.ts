export const PHONE = '+19295493683';
export const PHONE_LABEL = '+1 (929) 549-3683';
export const ASSISTANT_VOICE = 'Charon'; // Google Chirp 3 HD voice: Charon, Fenrir, Orus, Puck (male) · Aoede, Kore, Leda, Zephyr (female)

export const ROTATING_WORDS = ['Software', 'Web Development', 'UI/UX Design'];

export const TICKER = [
  { t: 'Web systems' },
  { t: 'Websites', outline: true },
  { t: 'AI chatbots' },
  { t: 'Custom software', outline: true },
  { t: 'E-commerce' },
  { t: 'UI/UX design', outline: true },
];

/* `id` is the project_id used for comments in Supabase: keep it unchanged so old comments stay attached. */
export interface Project {
  id: string;
  img: string;
  date: string;
  likes: number;
  comments: number;
  url: string;
  description: string;
}

export const PROJECTS: Project[] = [
  {
    id: 'EMMPO Landing Page',
    img: '/img/p1.webp',
    date: '20 Jan 2023',
    likes: 128,
    comments: 24,
    url: 'https://emmpo.com/',
    description:
      'An eye-catching landing page with a magazine-style layout, featuring stunning UI/UX design. Incorporates interactive elements, sleek typography, and a visually immersive experience that captivates visitors.',
  },
  {
    id: 'Portfolio Website',
    img: '/img/p2.webp',
    date: '20 Jan 2023',
    likes: 256,
    comments: 42,
    url: 'https://www.wrk-timepieces.com/products/acf-01',
    description:
      'An exquisite watch website featuring impeccable UI/UX design. Showcases our expertise in web development with seamless navigation, stunning visuals, and interactive product displays that elevate the user experience.',
  },
  {
    id: 'Task Management App',
    img: '/img/p3.webp',
    date: '20 Jan 2023',
    likes: 184,
    comments: 36,
    url: 'https://www.prettypatty.ch',
    description:
      'Experience our spectacular hamburger website with unique finishes, where outdated designs are a thing of the past. We now showcase the best contemporary designs, offering an immersive journey through our mouthwatering menu and stylish ambiance.',
  },
  {
    id: 'Social Media Dashboard',
    img: '/img/p4.webp',
    date: '20 Jan 2023',
    likes: 312,
    comments: 58,
    url: 'https://www.eyebot.co/',
    description:
      'An innovative eyewear website showcasing a stunning UI/UX design. Features an immersive product display, virtual try-on technology, and seamless browsing experience for our discerning clients.',
  },
];

export const BOARD_ROWS: [string, string, string, string][] = [
  ['MV-450', 'PROJECTS COMPLETED', '450+', 'LANDED'],
  ['MV-410', 'HAPPY CLIENTS', '410+', 'ON TIME'],
  ['MV-520', 'WEBSITES CREATED', '520+', 'LANDED'],
  ['MV-451', 'DIGITAL SOLUTIONS', '450+', 'BOARDING'],
];

export const REASONS: [string, string][] = [
  ['Quality', 'We guarantee the highest standards in our products and services, ensuring customer satisfaction.'],
  ['Experience', 'Our team of professionals has years of industry experience, ready to provide the best solutions.'],
  ['Support', 'We are always available to answer your questions and provide assistance, ensuring a worry-free experience.'],
  ['Innovation', 'We use cutting-edge technology and innovative methodologies to deliver efficient and tailored solutions.'],
  ['Results', 'We focus on generating real impact, providing strategies and products that meet your expectations and goals.'],
  ['Efficiency', 'We optimize every process to deliver speed and quality without compromising excellence.'],
];

export interface Service {
  code: string;
  title: string;
  description: string;
  meta: [string, string][];
}

export const SERVICES: Service[] = [
  {
    code: 'WSD',
    title: 'Web System Development',
    description:
      'We create custom web systems for businesses and enterprises. From management systems to cloud-based platforms, we develop efficient and scalable solutions.',
    meta: [['Class', 'Business'], ['For', 'Companies'], ['Built', 'Cloud-ready']],
  },
  {
    code: 'WEB',
    title: 'Website Creation',
    description:
      'We design and develop modern, optimized, and responsive websites. From corporate pages to online stores, we create engaging digital experiences.',
    meta: [['Class', 'Essential'], ['For', 'Every brand'], ['Built', 'Responsive']],
  },
  {
    code: 'BOT',
    title: 'Chatbot Development',
    description:
      'AI-powered chatbots that enhance customer interactions: natural language, intelligent answers, automated tasks and 24/7 support.',
    meta: [['Class', 'AI'], ['For', 'Support & sales'], ['Built', '24/7']],
  },
  {
    code: 'SFT',
    title: 'Software Development',
    description:
      'Cutting-edge software with state-of-the-art tools and frameworks: efficient, scalable and robust applications tailored to your needs.',
    meta: [['Class', 'Custom'], ['For', 'Your process'], ['Built', 'Scalable']],
  },
  {
    code: 'ECM',
    title: 'E-Commerce Development',
    description:
      'Tailored e-commerce from boutique shops to large marketplaces: scalable, secure and easy to buy from.',
    meta: [['Class', 'Retail'], ['For', 'Shops'], ['Built', 'Secure']],
  },
];

export interface Testimonial {
  name: string;
  role: string;
  quote: string;
  gender: 'm' | 'f';
}

export const TESTIMONIALS: Testimonial[] = [
  { name: 'Carlos Mendoza', role: 'E-Commerce', gender: 'm', quote: 'Thanks to their team, my business now has a modern and functional online store. Highly recommended!' },
  { name: 'Lucia Fernandez', role: 'Business Software', gender: 'f', quote: 'The invoicing system they developed for my company is fast and efficient. It saves us a lot of time.' },
  { name: 'Jose Rios', role: 'Web Design', gender: 'm', quote: 'My landing page looks amazing. I increased my clients thanks to their design and SEO optimization.' },
  { name: 'Andrea Gomez', role: 'Tech Support', gender: 'f', quote: 'Their technical support is excellent, they always respond quickly and solve any issue with my website.' },
];

export const BOOKING_SERVICES = ['Website', 'Web system', 'Chatbot', 'Software', 'E-commerce'];
export const BOOKING_SLOTS = ['9:00 AM', '10:30 AM', '12:00 PM', '2:00 PM', '3:30 PM', '5:00 PM'];
