// Open-source icons: Lucide (ISC license), imported as raw SVG strings.
import landmark from 'lucide-static/icons/landmark.svg?raw';
import fileText from 'lucide-static/icons/file-text.svg?raw';
import globe from 'lucide-static/icons/globe.svg?raw';
import bitcoin from 'lucide-static/icons/bitcoin.svg?raw';
import circleDollar from 'lucide-static/icons/circle-dollar-sign.svg?raw';
import banknote from 'lucide-static/icons/banknote.svg?raw';
import arrowRight from 'lucide-static/icons/arrow-right.svg?raw';
import chartLine from 'lucide-static/icons/chart-line.svg?raw';
import building2 from 'lucide-static/icons/building-2.svg?raw';

// One icon per dollar type: bank, bond paper, globe, digital, USD circle.
export const TYPE_ICON = {
  Oficial: landmark,
  MEP: fileText,
  CCL: globe,
  Cripto: bitcoin,
  USDC: circleDollar,
};

// Central bank mark for the BCRA reference pills.
export const BCRA_ICON = building2;

// Brand mark: pesos → growth (ARS → IBKR).
export const BRAND_MARK = banknote + arrowRight + chartLine;
