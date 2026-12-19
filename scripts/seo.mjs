// Runs after `vite build`. For search engines and link previews:
//  - writes the page content as plain HTML inside #root (React replaces it when it starts), so crawlers that
//    do not run JavaScript still read every heading, service, project and FAQ;
//  - adds structured data (business, services, website, FAQ) in JSON-LD;
//  - creates the Spanish page at /es/ with its own title, description, canonical and hreflang;
//  - writes sitemap.xml (with language alternates) and robots.txt.
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIST = path.join(ROOT, 'dist');
const SITE = 'https://maval.tech';

// Load the site's own content (TypeScript) so this page never drifts from what visitors see.
const tmp = path.join(ROOT, 'node_modules', '.seo-content.mjs');
await build({ entryPoints: [path.join(ROOT, 'src/data/content.ts')], bundle: true, format: 'esm', platform: 'node', outfile: tmp, logLevel: 'error' });
const C = await import(pathToFileURL(tmp).href + `?t=${Date.now()}`);
fs.rmSync(tmp, { force: true });

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const META = {
  en: {
    url: `${SITE}/`,
    locale: 'en_US',
    title: 'Maval Tech | Web Development, Custom Software & AI Chatbots in New York',
    desc: 'Maval Tech is a software development company in Manhattan, New York. We build websites, web systems, AI chatbots, custom software and e-commerce for businesses worldwide. Book a free 30-minute consultation.',
    short: 'Websites, web systems, AI chatbots and custom software from Manhattan, New York. Book a free 30-minute call.',
  },
  es: {
    url: `${SITE}/es/`,
    locale: 'es_ES',
    title: 'Maval Tech | Desarrollo Web, Software a Medida y Chatbots con IA',
    desc: 'Maval Tech es una empresa de desarrollo de software en Manhattan, Nueva York. Creamos páginas web, sistemas web, chatbots con IA, software a medida y tiendas online para negocios de todo el mundo, en español e inglés. Agenda una consulta gratis de 30 minutos.',
    short: 'Páginas web, sistemas web, chatbots con IA y software a medida desde Manhattan, Nueva York. Agenda una llamada gratis de 30 minutos.',
  },
};

const FAQ = {
  en: [
    ['What does Maval Tech do?', 'Maval Tech designs and builds websites, custom web systems, AI chatbots, custom software and e-commerce stores for companies and entrepreneurs.'],
    ['How much does a website or app cost?', 'The price depends on the scope: pages, features and integrations. In a free 30-minute call we review your project and give you a clear quote.'],
    ['Do you work with clients outside New York?', 'Yes. We are based in Manhattan, New York, and work remotely with clients worldwide, in English and Spanish.'],
    ['How do I start a project with Maval?', `Book a free 30-minute call from the website, talk to our AI assistant, or call ${C.PHONE_LABEL}.`],
  ],
  es: [
    ['¿Qué hace Maval Tech?', 'Maval Tech diseña y desarrolla páginas web, sistemas web a medida, chatbots con inteligencia artificial, software a medida y tiendas online para empresas y emprendedores.'],
    ['¿Cuánto cuesta una página web o una app?', 'El precio depende del alcance: páginas, funciones e integraciones. En una llamada gratis de 30 minutos revisamos tu proyecto y te damos una cotización clara.'],
    ['¿Trabajan con clientes fuera de Nueva York?', 'Sí. Estamos en Manhattan, Nueva York, y trabajamos de forma remota con clientes de todo el mundo, en español e inglés.'],
    ['¿Cómo empiezo un proyecto con Maval?', `Agenda una llamada gratis de 30 minutos desde la web, habla con nuestra asistente de IA o llámanos al ${C.PHONE_LABEL}.`],
  ],
};

const T = {
  en: { h1: 'We are experts in Software, Web Development and UI/UX Design', intro: 'At Maval, we transform ideas into innovative digital solutions. From web development to custom applications, we help you take your business to the next level.', services: 'Our Services', projects: 'Projects', why: 'Why work with us?', clients: 'What our clients say', contact: 'Ready for take-off?', contactP: 'Tell us what you want to build. The first 30-minute call is free, and you leave with a clear flight plan.', faq: 'Frequently asked questions', visit: 'Visit project', other: 'Ver en español', based: 'Based in Manhattan, New York · Working with clients worldwide', numbers: 'Maval in numbers' },
  es: { h1: 'Somos expertos en Software, Desarrollo Web y Diseño UI/UX', intro: 'En Maval transformamos ideas en soluciones digitales innovadoras. Desde desarrollo web hasta aplicaciones a medida, te ayudamos a llevar tu negocio al siguiente nivel.', services: 'Nuestros Servicios', projects: 'Proyectos', why: '¿Por qué trabajar con nosotros?', clients: 'Lo que dicen nuestros clientes', contact: '¿Listo para despegar?', contactP: 'Cuéntanos qué quieres construir. La primera llamada de 30 minutos es gratis y sales con un plan de vuelo claro.', faq: 'Preguntas frecuentes', visit: 'Ver proyecto', other: 'View in English', based: 'Ubicados en Manhattan, Nueva York · Trabajamos con clientes de todo el mundo', numbers: 'Maval en números' },
};

function body(l) {
  const t = T[l];
  const other = l === 'en' ? '/es/' : '/';
  return `<div class="seo-pre">
<header><a href="${other}" hreflang="${l === 'en' ? 'es' : 'en'}">${t.other}</a>
<nav><a href="#projects">${t.projects}</a> <a href="#why">${esc(t.why)}</a> <a href="#services">${t.services}</a> <a href="#contact">${esc(t.contact)}</a></nav></header>
<main>
<h1>${esc(t.h1)}</h1>
<p>${esc(t.intro)}</p>
<p><a href="tel:${C.PHONE}">${C.PHONE_LABEL}</a></p>
<section id="services"><h2>${t.services}</h2>
${C.SERVICES.map((s) => `<article><h3>${esc(s.title[l])}</h3><p>${esc(s.description[l])}</p></article>`).join('\n')}
</section>
<section id="projects"><h2>${t.projects}</h2>
${C.PROJECTS.map((p) => `<article><h3>${esc(p.id)}</h3><img src="${p.img}" alt="${esc(p.id)}" width="960" height="720" loading="lazy"><p>${esc(p.description[l])}</p><a href="${esc(p.url)}" rel="noopener">${t.visit}</a></article>`).join('\n')}
</section>
<section><h2>${t.numbers}</h2><ul>${C.BOARD_ROWS[l].map((r) => `<li>${esc(r[2])} ${esc(r[1].toLowerCase())}</li>`).join('')}</ul></section>
<section id="why"><h2>${esc(t.why)}</h2><ul>
${C.REASONS[l].map(([h, d]) => `<li><h3>${esc(h)}</h3><p>${esc(d)}</p></li>`).join('\n')}
</ul></section>
<section id="clients"><h2>${esc(t.clients)}</h2>
${C.TESTIMONIALS.map((q) => `<figure><blockquote>${esc(q.quote[l])}</blockquote><figcaption>${esc(q.name)}, ${esc(q.role[l])}</figcaption></figure>`).join('\n')}
</section>
<section><h2>${t.faq}</h2>
${FAQ[l].map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('\n')}
</section>
<section id="contact"><h2>${esc(t.contact)}</h2><p>${esc(t.contactP)}</p><p>${esc(t.based)}</p><p><a href="tel:${C.PHONE}">${C.PHONE_LABEL}</a></p></section>
</main>
</div>`;
}

function jsonLd(l) {
  const m = META[l];
  const org = {
    '@type': 'ProfessionalService',
    '@id': `${SITE}/#organization`,
    name: 'Maval Tech',
    alternateName: 'Maval',
    url: `${SITE}/`,
    logo: `${SITE}/images/logo.webp`,
    image: `${SITE}/images/logo.webp`,
    description: m.desc,
    telephone: C.PHONE,
    address: { '@type': 'PostalAddress', addressLocality: 'New York', addressRegion: 'NY', addressCountry: 'US' },
    geo: { '@type': 'GeoCoordinates', latitude: 40.7549, longitude: -73.984 },
    areaServed: { '@type': 'Place', name: l === 'es' ? 'Todo el mundo' : 'Worldwide' },
    knowsLanguage: ['en', 'es'],
    contactPoint: { '@type': 'ContactPoint', telephone: C.PHONE, contactType: 'sales', availableLanguage: ['English', 'Spanish'] },
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: l === 'es' ? 'Servicios de desarrollo de software' : 'Software development services',
      itemListElement: C.SERVICES.map((s) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: s.title[l], description: s.description[l] } })),
    },
  };
  const site = { '@type': 'WebSite', '@id': `${SITE}/#website`, url: `${SITE}/`, name: 'Maval Tech', inLanguage: ['en', 'es'], publisher: { '@id': `${SITE}/#organization` } };
  const page = { '@type': 'WebPage', '@id': `${m.url}#webpage`, url: m.url, name: m.title, description: m.desc, inLanguage: l, isPartOf: { '@id': `${SITE}/#website` }, about: { '@id': `${SITE}/#organization` } };
  const faq = { '@type': 'FAQPage', '@id': `${m.url}#faq`, inLanguage: l, mainEntity: FAQ[l].map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) };
  return `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': [org, site, page, faq] }).replace(/</g, '\\u003c')}</script>`;
}

function head(l) {
  const m = META[l];
  return `<title>${esc(m.title)}</title>
  <meta name="description" content="${esc(m.desc)}" />
  <link rel="canonical" href="${m.url}" />
  <link rel="alternate" hreflang="en" href="${SITE}/" />
  <link rel="alternate" hreflang="es" href="${SITE}/es/" />
  <link rel="alternate" hreflang="x-default" href="${SITE}/" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Maval Tech" />
  <meta property="og:locale" content="${m.locale}" />
  <meta property="og:locale:alternate" content="${l === 'en' ? 'es_ES' : 'en_US'}" />
  <meta property="og:title" content="${esc(m.title)}" />
  <meta property="og:description" content="${esc(m.short)}" />
  <meta property="og:url" content="${m.url}" />
  <meta property="og:image" content="${SITE}/images/logo.webp" />
  <meta property="og:image:alt" content="Maval Tech" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(m.title)}" />
  <meta name="twitter:description" content="${esc(m.short)}" />
  <meta name="twitter:image" content="${SITE}/images/logo.webp" />
  ${jsonLd(l)}`;
}

const src = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
const between = /<!--seo:head-->[\s\S]*?<!--\/seo:head-->/;
if (!between.test(src) || !src.includes('<div id="root"></div>')) throw new Error('index.html is missing the seo markers');

/* Content-Security-Policy: the browser runs only this site's own scripts (plus the one inline theme script,
   allowed by its exact hash) and talks only to this site and Supabase. Injected HTML or scripts would not run. */
function csp(html) {
  const supa = (fs.readFileSync(path.join(ROOT, '.env.local'), 'utf8').match(/VITE_SUPABASE_URL=(\S+)/) ?? [])[1]?.replace(/\/$/, '') ?? '';
  const hashes = [...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g)]
    .map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
  const policy = [
    "default-src 'self'",
    `script-src 'self' ${hashes.join(' ')}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    "media-src 'self' blob: data:",
    `connect-src 'self' ${supa}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "frame-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    'upgrade-insecure-requests',
  ].join('; ');
  return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n  <meta http-equiv="Content-Security-Policy" content="${policy}" />\n  <meta name="referrer" content="strict-origin-when-cross-origin" />`);
}

const page = (l) => csp(src
  .replace(/<html lang="[a-z]+"/, `<html lang="${l}"`)
  .replace(between, `<!--seo:head-->\n  ${head(l)}\n  <!--/seo:head-->`)
  .replace('<div id="root"></div>', `<div id="root">${body(l)}</div>`));

fs.writeFileSync(path.join(DIST, 'index.html'), page('en'));
fs.mkdirSync(path.join(DIST, 'es'), { recursive: true });
fs.writeFileSync(path.join(DIST, 'es', 'index.html'), page('es'));

const today = new Date().toISOString().slice(0, 10);
const alt = `\n    <xhtml:link rel="alternate" hreflang="en" href="${SITE}/"/>\n    <xhtml:link rel="alternate" hreflang="es" href="${SITE}/es/"/>\n    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}/"/>`;
fs.writeFileSync(path.join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
  <url>
    <loc>${SITE}/</loc>
    <lastmod>${today}</lastmod>${alt}
  </url>
  <url>
    <loc>${SITE}/es/</loc>
    <lastmod>${today}</lastmod>${alt}
  </url>
</urlset>
`);
fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *
Allow: /
Disallow: /test/

Sitemap: ${SITE}/sitemap.xml
`);
console.log(`seo: index.html (en), es/index.html, sitemap.xml, robots.txt · ${C.SERVICES.length} services, ${C.PROJECTS.length} projects`);
