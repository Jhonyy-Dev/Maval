import type { Lang } from '../lib/i18n';

export const PHONE = '+19295493683';
export const PHONE_LABEL = '+1 (929) 549-3683';
/* Google Chirp 3 HD voice of the assistant.
   Female: Aoede, Kore, Leda, Zephyr, Achernar, Autonoe, Callirrhoe, Despina, Erinome, Gacrux, Laomedeia, Pulcherrima, Sulafat, Vindemiatrix.
   Male: Charon, Fenrir, Orus, Puck, and others. */
export const ASSISTANT_VOICE = 'Sulafat';

/** Text in both languages. */
export type Bi = { en: string; es: string };
export const pick = (l: Lang, b: Bi) => b[l];

export const ROTATING_WORDS: Record<Lang, string[]> = {
  en: ['Software', 'Web Development', 'UI/UX Design'],
  es: ['Software', 'Desarrollo Web', 'Diseño UI/UX'],
};

export const TICKER: { t: Bi; outline?: boolean }[] = [
  { t: { en: 'Web systems', es: 'Sistemas web' } },
  { t: { en: 'Websites', es: 'Páginas web' }, outline: true },
  { t: { en: 'AI chatbots', es: 'Chatbots con IA' } },
  { t: { en: 'Custom software', es: 'Software a medida' }, outline: true },
  { t: { en: 'E-commerce', es: 'E-commerce' } },
  { t: { en: 'UI/UX design', es: 'Diseño UI/UX' }, outline: true },
];

/* `id` is the project_id used for comments in Supabase: keep it unchanged so old comments stay attached. */
export interface Project {
  id: string;
  img: string;
  date: string;
  likes: number;
  comments: number;
  url: string;
  description: Bi;
}

export const PROJECTS: Project[] = [
  {
    id: 'EMMPO Landing Page',
    img: '/img/p1.webp',
    date: '20 Jan 2023',
    likes: 128,
    comments: 24,
    url: 'https://emmpo.com/',
    description: {
      en: 'An eye-catching landing page with a magazine-style layout, featuring stunning UI/UX design. Incorporates interactive elements, sleek typography, and a visually immersive experience that captivates visitors.',
      es: 'Una landing page llamativa con diseño estilo revista y una UI/UX impactante. Incluye elementos interactivos, tipografía elegante y una experiencia visual inmersiva que atrapa a los visitantes.',
    },
  },
  {
    id: 'Portfolio Website',
    img: '/img/p2.webp',
    date: '20 Jan 2023',
    likes: 256,
    comments: 42,
    url: 'https://www.wrk-timepieces.com/products/acf-01',
    description: {
      en: 'An exquisite watch website featuring impeccable UI/UX design. Showcases our expertise in web development with seamless navigation, stunning visuals, and interactive product displays that elevate the user experience.',
      es: 'Una exquisita web de relojes con un diseño UI/UX impecable. Muestra nuestra experiencia en desarrollo web con navegación fluida, visuales impactantes y vitrinas de producto interactivas que elevan la experiencia del usuario.',
    },
  },
  {
    id: 'Task Management App',
    img: '/img/p3.webp',
    date: '20 Jan 2023',
    likes: 184,
    comments: 36,
    url: 'https://www.prettypatty.ch',
    description: {
      en: 'Experience our spectacular hamburger website with unique finishes, where outdated designs are a thing of the past. We now showcase the best contemporary designs, offering an immersive journey through our mouthwatering menu and stylish ambiance.',
      es: 'Descubre nuestra espectacular web de hamburguesas con acabados únicos, donde los diseños anticuados quedaron en el pasado. Mostramos lo mejor del diseño contemporáneo con un recorrido inmersivo por un menú irresistible y un ambiente con estilo.',
    },
  },
  {
    id: 'Social Media Dashboard',
    img: '/img/p4.webp',
    date: '20 Jan 2023',
    likes: 312,
    comments: 58,
    url: 'https://www.eyebot.co/',
    description: {
      en: 'An innovative eyewear website showcasing a stunning UI/UX design. Features an immersive product display, virtual try-on technology, and seamless browsing experience for our discerning clients.',
      es: 'Una innovadora web de lentes con un diseño UI/UX impactante. Ofrece una vitrina de producto inmersiva, prueba virtual de lentes y una navegación fluida para clientes exigentes.',
    },
  },
];

export const BOARD_ROWS: Record<Lang, [string, string, string, string][]> = {
  en: [
    ['MV-450', 'PROJECTS COMPLETED', '450+', 'LANDED'],
    ['MV-410', 'HAPPY CLIENTS', '410+', 'ON TIME'],
    ['MV-520', 'WEBSITES CREATED', '520+', 'LANDED'],
    ['MV-451', 'DIGITAL SOLUTIONS', '450+', 'BOARDING'],
  ],
  es: [
    ['MV-450', 'PROYECTOS COMPLETADOS', '450+', 'ATERRIZÓ'],
    ['MV-410', 'CLIENTES FELICES', '410+', 'A TIEMPO'],
    ['MV-520', 'SITIOS WEB CREADOS', '520+', 'ATERRIZÓ'],
    ['MV-451', 'SOLUCIONES DIGITALES', '450+', 'EMBARCANDO'],
  ],
};

export const REASONS: Record<Lang, [string, string][]> = {
  en: [
    ['Quality', 'We guarantee the highest standards in our products and services, ensuring customer satisfaction.'],
    ['Experience', 'Our team of professionals has years of industry experience, ready to provide the best solutions.'],
    ['Support', 'We are always available to answer your questions and provide assistance, ensuring a worry-free experience.'],
    ['Innovation', 'We use cutting-edge technology and innovative methodologies to deliver efficient and tailored solutions.'],
    ['Results', 'We focus on generating real impact, providing strategies and products that meet your expectations and goals.'],
    ['Efficiency', 'We optimize every process to deliver speed and quality without compromising excellence.'],
  ],
  es: [
    ['Calidad', 'Garantizamos los más altos estándares en nuestros productos y servicios, asegurando la satisfacción del cliente.'],
    ['Experiencia', 'Nuestro equipo de profesionales tiene años de experiencia en la industria, listo para darte las mejores soluciones.'],
    ['Soporte', 'Siempre estamos disponibles para responder tus preguntas y ayudarte, para que tengas una experiencia sin preocupaciones.'],
    ['Innovación', 'Usamos tecnología de punta y metodologías innovadoras para entregar soluciones eficientes y a tu medida.'],
    ['Resultados', 'Nos enfocamos en generar un impacto real, con estrategias y productos que cumplen tus expectativas y metas.'],
    ['Eficiencia', 'Optimizamos cada proceso para entregar rapidez y calidad sin sacrificar la excelencia.'],
  ],
};

export interface Service {
  code: string;
  title: Bi;
  description: Bi;
  meta: [Bi, Bi][];
}

const CLASS: Bi = { en: 'Class', es: 'Clase' }, FOR: Bi = { en: 'For', es: 'Para' }, BUILT: Bi = { en: 'Built', es: 'Hecho' };

export const SERVICES: Service[] = [
  {
    code: 'WSD',
    title: { en: 'Web System Development', es: 'Desarrollo de Sistemas Web' },
    description: {
      en: 'We create custom web systems for businesses and enterprises. From management systems to cloud-based platforms, we develop efficient and scalable solutions.',
      es: 'Creamos sistemas web a medida para negocios y empresas. Desde sistemas de gestión hasta plataformas en la nube, desarrollamos soluciones eficientes y escalables.',
    },
    meta: [[CLASS, { en: 'Business', es: 'Negocios' }], [FOR, { en: 'Companies', es: 'Empresas' }], [BUILT, { en: 'Cloud-ready', es: 'Para la nube' }]],
  },
  {
    code: 'WEB',
    title: { en: 'Website Creation', es: 'Creación de Páginas Web' },
    description: {
      en: 'We design and develop modern, optimized, and responsive websites. From corporate pages to online stores, we create engaging digital experiences.',
      es: 'Diseñamos y desarrollamos páginas web modernas, optimizadas y adaptables a cualquier pantalla. Desde webs corporativas hasta tiendas online, creamos experiencias digitales atractivas.',
    },
    meta: [[CLASS, { en: 'Essential', es: 'Esencial' }], [FOR, { en: 'Every brand', es: 'Toda marca' }], [BUILT, { en: 'Responsive', es: 'Adaptable' }]],
  },
  {
    code: 'BOT',
    title: { en: 'Chatbot Development', es: 'Desarrollo de Chatbots' },
    description: {
      en: 'AI-powered chatbots that enhance customer interactions: natural language, intelligent answers, automated tasks and 24/7 support.',
      es: 'Chatbots con inteligencia artificial que mejoran la atención a tus clientes: lenguaje natural, respuestas inteligentes, tareas automáticas y soporte 24/7.',
    },
    meta: [[CLASS, { en: 'AI', es: 'IA' }], [FOR, { en: 'Support & sales', es: 'Soporte y ventas' }], [BUILT, { en: '24/7', es: '24/7' }]],
  },
  {
    code: 'SFT',
    title: { en: 'Software Development', es: 'Desarrollo de Software' },
    description: {
      en: 'Cutting-edge software with state-of-the-art tools and frameworks: efficient, scalable and robust applications tailored to your needs.',
      es: 'Software de vanguardia con las mejores herramientas y frameworks: aplicaciones eficientes, escalables y robustas, hechas a tu medida.',
    },
    meta: [[CLASS, { en: 'Custom', es: 'A medida' }], [FOR, { en: 'Your process', es: 'Tu proceso' }], [BUILT, { en: 'Scalable', es: 'Escalable' }]],
  },
  {
    code: 'ECM',
    title: { en: 'E-Commerce Development', es: 'Desarrollo de E-Commerce' },
    description: {
      en: 'Tailored e-commerce from boutique shops to large marketplaces: scalable, secure and easy to buy from.',
      es: 'Comercio electrónico a medida, desde tiendas boutique hasta grandes marketplaces: escalable, seguro y fácil para comprar.',
    },
    meta: [[CLASS, { en: 'Retail', es: 'Ventas' }], [FOR, { en: 'Shops', es: 'Tiendas' }], [BUILT, { en: 'Secure', es: 'Seguro' }]],
  },
];

export interface Testimonial {
  name: string;
  role: Bi;
  quote: Bi;
  gender: 'm' | 'f';
}

export const TESTIMONIALS: Testimonial[] = [
  {
    name: 'Carlos Mendoza', gender: 'm', role: { en: 'E-Commerce', es: 'E-Commerce' },
    quote: { en: 'Thanks to their team, my business now has a modern and functional online store. Highly recommended!', es: 'Gracias a su equipo, mi negocio ahora tiene una tienda online moderna y funcional. ¡Muy recomendados!' },
  },
  {
    name: 'Lucia Fernandez', gender: 'f', role: { en: 'Business Software', es: 'Software empresarial' },
    quote: { en: 'The invoicing system they developed for my company is fast and efficient. It saves us a lot of time.', es: 'El sistema de facturación que desarrollaron para mi empresa es rápido y eficiente. Nos ahorra muchísimo tiempo.' },
  },
  {
    name: 'Jose Rios', gender: 'm', role: { en: 'Web Design', es: 'Diseño web' },
    quote: { en: 'My landing page looks amazing. I increased my clients thanks to their design and SEO optimization.', es: 'Mi landing page se ve increíble. Aumenté mis clientes gracias a su diseño y optimización SEO.' },
  },
  {
    name: 'Andrea Gomez', gender: 'f', role: { en: 'Tech Support', es: 'Soporte técnico' },
    quote: { en: 'Their technical support is excellent, they always respond quickly and solve any issue with my website.', es: 'Su soporte técnico es excelente: siempre responden rápido y resuelven cualquier problema de mi web.' },
  },
];

export const BOOKING_SERVICES: Record<Lang, string[]> = {
  en: ['Website', 'Web system', 'Chatbot', 'Software', 'E-commerce'],
  es: ['Página web', 'Sistema web', 'Chatbot', 'Software', 'E-commerce'],
};
export const BOOKING_SLOTS = ['9:00 AM', '10:30 AM', '12:00 PM', '2:00 PM', '3:30 PM', '5:00 PM'];
