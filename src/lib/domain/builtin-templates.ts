// src/lib/domain/builtin-templates.ts
// Plantillas iniciales editables. Replican una estructura de trabajo, no un negocio ni código.

import type { TemplateData } from "./types";

export type BuiltinTemplate = {
  name: string;
  description: string;
  data: TemplateData;
};

const ecommerce: TemplateData = {
  version: 1,
  phases: [
    { key: "f1", name: "Base técnica", position: 0 },
    { key: "f2", name: "Catálogo y pagos", position: 1 },
    { key: "f3", name: "Operación", position: 2 },
    { key: "f4", name: "Lanzamiento", position: 3 },
  ],
  tasks: [
    {
      key: "t1", phaseKey: "f1", title: "Montar tienda y dominio",
      description: "Instalación base, dominio propio y certificado.",
      weight: 3, category: "construccion", priority: "alta",
      acceptance_criteria: "La tienda carga en el dominio definitivo con HTTPS.",
      checklist: ["Dominio apuntado", "HTTPS activo", "Entorno de pruebas"], dependsOn: [],
    },
    {
      key: "t2", phaseKey: "f1", title: "Diseño de plantilla y páginas legales",
      description: "Home, ficha de producto, carrito y páginas legales.",
      weight: 5, category: "construccion", priority: "media",
      acceptance_criteria: "Las cuatro plantillas se ven correctas en móvil y ordenador.",
      checklist: ["Home", "Ficha", "Carrito", "Aviso legal y devoluciones"], dependsOn: ["t1"],
    },
    {
      key: "t3", phaseKey: "f2", title: "Alta de proveedor y márgenes",
      description: "Proveedor confirmado, precios de coste y margen por producto.",
      weight: 5, category: "lanzamiento", priority: "critica",
      acceptance_criteria: "Cada producto tiene coste, precio y margen calculado por escrito.",
      checklist: ["Proveedor confirmado", "Costes recibidos", "Margen mínimo definido"], dependsOn: [],
    },
    {
      key: "t4", phaseKey: "f2", title: "Cargar catálogo real",
      description: "Fotos, descripciones, stock y variantes.",
      weight: 8, category: "lanzamiento", priority: "alta",
      acceptance_criteria: "Todos los productos publicados tienen foto, precio y stock reales.",
      checklist: ["Fotos", "Descripciones", "Stock inicial"], dependsOn: ["t2", "t3"],
    },
    {
      key: "t5", phaseKey: "f2", title: "Pasarela de pago en producción",
      description: "Pagos reales configurados y probados.",
      weight: 3, category: "construccion", priority: "critica",
      acceptance_criteria: "Una compra real de prueba se cobra y aparece en el panel de pagos.",
      checklist: ["Cuenta verificada", "Métodos activos", "Compra de prueba"], dependsOn: ["t2"],
    },
    {
      key: "t6", phaseKey: "f3", title: "Envíos y devoluciones",
      description: "Tarifas, plazos y proceso de devolución.",
      weight: 3, category: "lanzamiento", priority: "media",
      acceptance_criteria: "Las tarifas coinciden con las del transportista contratado.",
      checklist: ["Tarifas cargadas", "Embalaje", "Proceso de devolución"], dependsOn: ["t3"],
    },
    {
      key: "t7", phaseKey: "f3", title: "Emails transaccionales",
      description: "Confirmación, envío y devolución.",
      weight: 2, category: "construccion", priority: "media",
      acceptance_criteria: "Los tres correos llegan a bandeja de entrada, no a spam.",
      checklist: ["Confirmación", "Envío", "Devolución"], dependsOn: ["t5"],
    },
    {
      key: "t8", phaseKey: "f4", title: "Prueba de compra completa",
      description: "Recorrido de cliente de principio a fin con producto real.",
      weight: 3, category: "lanzamiento", priority: "critica",
      acceptance_criteria: "Un pedido real llega al cliente y el dinero está liquidado.",
      checklist: ["Pedido", "Cobro", "Entrega", "Factura"], dependsOn: ["t4", "t5", "t6", "t7"],
    },
    {
      key: "t9", phaseKey: "f4", title: "Analítica y seguimiento",
      description: "Medición de visitas y conversión.",
      weight: 2, category: "lanzamiento", priority: "baja",
      acceptance_criteria: "El panel registra al menos una compra de prueba.",
      checklist: ["Medición instalada", "Evento de compra"], dependsOn: ["t5"],
    },
  ],
};

const saas: TemplateData = {
  version: 1,
  phases: [
    { key: "f1", name: "Descubrimiento", position: 0 },
    { key: "f2", name: "Producto mínimo", position: 1 },
    { key: "f3", name: "Cobro y cuentas", position: 2 },
    { key: "f4", name: "Salida al mercado", position: 3 },
  ],
  tasks: [
    {
      key: "t1", phaseKey: "f1", title: "Definir problema y usuario",
      description: "A quién sirve y qué dolor resuelve.",
      weight: 2, category: "construccion", priority: "alta",
      acceptance_criteria: "Una página con perfil de usuario, problema y alternativa actual.",
      checklist: ["Perfil", "Problema", "Alternativas"], dependsOn: [],
    },
    {
      key: "t2", phaseKey: "f1", title: "Entrevistas con cinco usuarios",
      description: "Validación del problema antes de construir.",
      weight: 5, category: "construccion", priority: "alta",
      acceptance_criteria: "Cinco entrevistas con notas y conclusión escrita.",
      checklist: ["Guion", "Cinco entrevistas", "Conclusiones"], dependsOn: ["t1"],
    },
    {
      key: "t3", phaseKey: "f2", title: "Autenticación y cuentas",
      description: "Registro, acceso y aislamiento de datos.",
      weight: 5, category: "construccion", priority: "critica",
      acceptance_criteria: "Un usuario no puede ver datos de otro. Probado con dos cuentas.",
      checklist: ["Registro", "Acceso", "Aislamiento probado"], dependsOn: ["t1"],
    },
    {
      key: "t4", phaseKey: "f2", title: "Funcionalidad central",
      description: "El flujo que justifica el producto.",
      weight: 8, category: "construccion", priority: "critica",
      acceptance_criteria: "Un usuario completa el flujo principal sin ayuda.",
      checklist: ["Flujo principal", "Estados vacíos", "Errores"], dependsOn: ["t3"],
    },
    {
      key: "t5", phaseKey: "f3", title: "Suscripción y facturación",
      description: "Planes, cobro recurrente y facturas.",
      weight: 5, category: "construccion", priority: "alta",
      acceptance_criteria: "Un cobro de prueba genera suscripción activa y factura.",
      checklist: ["Planes", "Checkout", "Webhook", "Factura"], dependsOn: ["t3"],
    },
    {
      key: "t6", phaseKey: "f3", title: "Panel de cuenta",
      description: "Cambiar plan, cancelar y ver facturas.",
      weight: 3, category: "construccion", priority: "media",
      acceptance_criteria: "El usuario cancela y recupera el acceso sin intervención manual.",
      checklist: ["Cambio de plan", "Cancelación", "Historial"], dependsOn: ["t5"],
    },
    {
      key: "t7", phaseKey: "f4", title: "Página pública y precios",
      description: "Explicación del producto y tarifa.",
      weight: 3, category: "lanzamiento", priority: "alta",
      acceptance_criteria: "La página explica el problema, la solución y el precio sin ambigüedad.",
      checklist: ["Mensaje", "Precios", "Preguntas frecuentes"], dependsOn: ["t2"],
    },
    {
      key: "t8", phaseKey: "f4", title: "Diez primeros usuarios",
      description: "Captación manual y seguimiento.",
      weight: 5, category: "lanzamiento", priority: "alta",
      acceptance_criteria: "Diez cuentas activas con al menos un uso real cada una.",
      checklist: ["Lista de contactos", "Invitaciones", "Seguimiento"], dependsOn: ["t4", "t7"],
    },
    {
      key: "t9", phaseKey: "f4", title: "Soporte y documentación básica",
      description: "Cómo se pide ayuda y dónde se responde.",
      weight: 2, category: "lanzamiento", priority: "media",
      acceptance_criteria: "Existe un canal de soporte con respuesta comprometida por escrito.",
      checklist: ["Canal", "Guía de uso", "Tiempo de respuesta"], dependsOn: ["t4"],
    },
  ],
};

const servicios: TemplateData = {
  version: 1,
  phases: [
    { key: "f1", name: "Oferta", position: 0 },
    { key: "f2", name: "Web", position: 1 },
    { key: "f3", name: "Captación", position: 2 },
    { key: "f4", name: "Entrega", position: 3 },
  ],
  tasks: [
    {
      key: "t1", phaseKey: "f1", title: "Definir servicios y precios",
      description: "Qué se vende, con qué alcance y a qué precio.",
      weight: 3, category: "construccion", priority: "critica",
      acceptance_criteria: "Cada servicio tiene alcance, precio y qué queda fuera, por escrito.",
      checklist: ["Servicios", "Precios", "Exclusiones"], dependsOn: [],
    },
    {
      key: "t2", phaseKey: "f2", title: "Estructura y contenido de la web",
      description: "Páginas necesarias y textos reales.",
      weight: 5, category: "construccion", priority: "alta",
      acceptance_criteria: "Todas las páginas tienen texto definitivo, sin relleno.",
      checklist: ["Inicio", "Servicios", "Sobre mí", "Contacto"], dependsOn: ["t1"],
    },
    {
      key: "t3", phaseKey: "f2", title: "Formulario de contacto operativo",
      description: "Recepción fiable de solicitudes.",
      weight: 3, category: "construccion", priority: "alta",
      acceptance_criteria: "Un envío de prueba llega al correo y queda registrado.",
      checklist: ["Formulario", "Aviso por correo", "Registro"], dependsOn: ["t2"],
    },
    {
      key: "t4", phaseKey: "f2", title: "Textos legales y privacidad",
      description: "Aviso legal, privacidad y cookies.",
      weight: 2, category: "lanzamiento", priority: "media",
      acceptance_criteria: "Los tres textos están publicados y enlazados desde el pie.",
      checklist: ["Aviso legal", "Privacidad", "Cookies"], dependsOn: ["t2"],
    },
    {
      key: "t5", phaseKey: "f3", title: "Presencia en buscadores",
      description: "Indexación y ficha local.",
      weight: 3, category: "lanzamiento", priority: "media",
      acceptance_criteria: "La web aparece al buscar el nombre del negocio.",
      checklist: ["Sitemap", "Indexación", "Ficha local"], dependsOn: ["t2"],
    },
    {
      key: "t6", phaseKey: "f3", title: "Primeros veinte contactos",
      description: "Lista de posibles clientes y primer envío.",
      weight: 5, category: "lanzamiento", priority: "alta",
      acceptance_criteria: "Veinte contactos registrados con estado de respuesta.",
      checklist: ["Lista", "Mensaje", "Seguimiento"], dependsOn: ["t1"],
    },
    {
      key: "t7", phaseKey: "f4", title: "Proceso de alta de cliente",
      description: "Del sí al inicio del trabajo.",
      weight: 3, category: "construccion", priority: "media",
      acceptance_criteria: "Existe presupuesto, contrato y checklist de arranque reutilizables.",
      checklist: ["Presupuesto", "Contrato", "Arranque"], dependsOn: ["t1"],
    },
    {
      key: "t8", phaseKey: "f4", title: "Facturación y cobro",
      description: "Emisión de facturas y seguimiento de pagos.",
      weight: 3, category: "lanzamiento", priority: "alta",
      acceptance_criteria: "Una factura real emitida y cobrada con su registro contable.",
      checklist: ["Plantilla de factura", "Método de cobro", "Registro"], dependsOn: ["t7"],
    },
  ],
};

export const BUILTIN_TEMPLATES: BuiltinTemplate[] = [
  {
    name: "Ecommerce",
    description:
      "Tienda online: base técnica, catálogo y proveedor, operación y prueba de compra real.",
    data: ecommerce,
  },
  {
    name: "SaaS",
    description:
      "Producto de suscripción: descubrimiento, producto mínimo, cobro y primeros usuarios.",
    data: saas,
  },
  {
    name: "Web de servicios",
    description:
      "Servicios profesionales: oferta, web, captación y proceso de entrega y cobro.",
    data: servicios,
  },
];
