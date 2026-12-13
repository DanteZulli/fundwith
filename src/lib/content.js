// All copy and external links live here.
// Keep provider values out of the text: the API supplies live quotes, and the
// default fees are editable estimates in calc.js. If a link changes, update it
// here only.

export const SOURCES = {
  comparadolar: { t: 'Cotizaciones en vivo (comparadolar)', u: 'https://comparadolar.ar' },
  bcra: { t: 'Tipos de cambio oficiales (BCRA)', u: 'https://www.bcra.gob.ar' },
  ibkrFund: {
    t: 'Fondear tu cuenta (IBKR)',
    u: 'https://brokerage.ibkr.com/en/support/fund-my-account.php',
  },
  ibkrStablecoin: {
    t: 'Depósitos con stablecoin (IBKR)',
    u: 'https://www.interactivebrokers.com/en/trading/stablecoin.php',
  },
  ibkrStablecoinFaq: {
    t: 'Preguntas sobre stablecoin (IBKR)',
    u: 'https://www.interactivebrokers.com/lib/cstools/faq/content/1331500535',
  },
  ibkrDirectDebit: {
    t: 'Depósito directo en pesos (IBKR)',
    u: 'https://www.interactivebrokers.com/en/general/about/mediaRelations/8-18-26.php',
  },
  cclGuide: {
    t: 'Guía de fondeo por CCL (Wallbit)',
    u: 'https://wallbit.io/es/blog/fund-ibkr-from-argentina',
  },
  cclDeposits: {
    t: 'Guía de depósitos desde Argentina (Wallbit)',
    u: 'https://help.wallbit.io/es/articles/10004412-cuanto-cuesta-depositar-usd-en-wallbit-desde-argentina',
  },
  cclPricing: {
    t: 'Referencia de comisiones de billeteras (Wallbit)',
    u: 'https://www.wallbit.io/es/pricing',
  },
  swiftBankFees: {
    t: 'Tarifario internacional de referencia (BBVA)',
    u: 'https://www.bbva.com.ar/tablas/comision.pdf',
  },
  swiftBankFees2: {
    t: 'Tarifario internacional de referencia (Galicia)',
    u: 'https://www.galicia.ar/content/dam/galicia/emails/personas/comisiones-minoristas/Tarifario_transferencias_Internacionales_personas_100426.pdf',
  },
  cclRestriction: {
    t: 'Restricción cambiaria al girar al exterior (Clarín)',
    u: 'https://clarin.com/economia/banco-central-libero-varias-capas-cepo-puso-extendio-alcance-restriccion-clave_0_iYfppq8hkJ.html',
  },
  acaFees: {
    t: 'Aranceles de transferencia de títulos (ACA Valores)',
    u: 'https://acavalores.com.ar/comisiones.html',
  },
  internationalWallet: {
    t: 'Disponibilidad de billeteras internacionales en Argentina (LocalBridge)',
    u: 'https://localbridge.com/es/blog/wise-en-argentina',
  },
  userReportCcl: {
    t: 'Reporte de usuario · fondeo por CCL (Reddit)',
    u: 'https://www.reddit.com/r/merval/comments/1fuhdzr/fondear_ibkr_con_dolares_analisis_de_alternativas/',
  },
  userReportDirect: {
    t: 'Reporte de usuario · depósito directo (Reddit)',
    u: 'https://www.reddit.com/r/merval/comments/1wz2gjx/se_viene_la_posibilidad_de_fondear_ibkr_en_pesos/',
  },
  author: { t: 'dantezulli.ar', u: 'https://dantezulli.ar' },
  repo: { t: 'GitHub', u: 'https://github.com/DanteZulli/fundwith' },
};

export const PATH_INFO = {
  usdc: {
    name: 'Crypto USDC → IBKR',
    hints: {
      commission: 'Comisión de tu exchange al comprar USDC.',
      network: 'Retiro de tu exchange y costo de la red.',
      conversion: 'Conversión de la stablecoin al acreditar en IBKR. Ajustá el porcentaje y el mínimo de tu proveedor.',
    },
    tips: [
      'La cotización más baja no siempre es la más barata: sumá comisión, red y conversión.',
      'Ajustá la comisión según tu exchange.',
      'Verificá si tu broker cobra por recibir.',
      'Elegí bien la red al retirar: una red equivocada puede perder los fondos.',
      'Revisá los límites de depósito vigentes en IBKR.',
    ],
    sources: [SOURCES.ibkrStablecoin, SOURCES.ibkrStablecoinFaq, SOURCES.ibkrFund],
  },
  ach: {
    name: 'CCL → ACH → IBKR',
    hints: {
      fee: 'Comisión de tu billetera o banco al enviar por ACH.',
    },
    tips: [
      'Depositás pesos en una billetera con cuenta en EE.UU. y te acredita USD a cotización CCL.',
      'Si partís de dólares locales (MEP u Oficial), la conversión a CCL paga el spread; mirá la aclaración debajo de las tarjetas.',
      'Ajustá la comisión de tu billetera.',
      'Verificá si tu broker cobra por recibir.',
      'Verificá que tu billetera permita transferencias ACH a brokers.',
    ],
    sources: [SOURCES.ibkrFund, SOURCES.cclGuide, SOURCES.cclDeposits, SOURCES.userReportCcl],
  },
  swift: {
    name: 'CCL → SWIFT → ACH → IBKR',
    hints: {
      wire: 'Costo del giro internacional de tu banco.',
      ach: 'Comisión de la cuenta en EE.UU. al enviar por ACH.',
    },
    tips: [
      'El camino arranca en CCL; si partís de MEP u Oficial, pagás el spread de conversión.',
      'IBKR no acepta cables directos desde bancos argentinos: primero a tu banco en EE.UU.',
      'Al girar al exterior pueden aplicar restricciones cambiarias; revisá la normativa vigente.',
      'Ajustá las comisiones de tu banco y de la cuenta receptora.',
    ],
    sources: [
      SOURCES.cclGuide,
      SOURCES.cclPricing,
      SOURCES.swiftBankFees,
      SOURCES.swiftBankFees2,
      SOURCES.cclRestriction,
    ],
  },
  safety: {
    name: 'Pesos → débito directo → IBKR',
    hints: {
      margin: 'Margen del proveedor sobre la cotización CCL.',
      fee: 'Comisión fija por transacción.',
    },
    tips: [
      'Depósito directo en pesos; el proveedor aplica un margen sobre el CCL y una comisión fija.',
      'El total en pesos se ve antes de confirmar.',
      'Solo depósitos; si se rechaza, la reconversión corre por tu cuenta.',
    ],
    sources: [SOURCES.ibkrDirectDebit, SOURCES.ibkrFund, SOURCES.userReportDirect],
  },
};
