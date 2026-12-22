/**
 * Contextual Family Trees (CFT) — Localization (EN / PL / PT)
 * Ported from jlmborges/ContextualFamilyTrees (GPL-3.0-or-later).
 */

export interface CftStrings {
  titleFor: (husband: string, wife: string) => string;
  generatedOn: (date: string) => string;
  bornPrefix: string;
  diedPrefix: string;
  legendTitle: string;
  husband: string;
  wife: string;
  marriageRecorded: string;
  marriageDateKnown: string;
  divorceDateKnown: string;
  divorceRecorded: string;
  missingDates: string;
  previousMarriage: string;
  subsequentMarriage: string;
  male: string;
  female: string;
  unknownSex: string;
  children: string;
  stateNoNews: string;
  stateInfant: string;
  stateMinor: string;
  stateAdult: string;
  statePartner: string;
  stateDescendants: string;
  stateAncestor: string;
  footDotted: string;
  footPrefixes: string;
  footDashed: string;
  btnLegend: string;
  btnClose: string;
  btnFit: string;
  btnZoomIn: string;
  btnZoomOut: string;
  btnFocusRoot: string;
  coupleLabel: string;
  parentsCoupleNote: (personName: string) => string;
  loading: string;
  retry: string;
  loadError: string;
  partial: string;
  selected: string;
  noCoupleEmpty: string;
  secTree: string;
  secDisplay: string;
  secColors: string;
  fAncestorGens: string;
  fMaxAge: string;
  fAutoSpan: string;
  fCoupleSpan: string;
  fShowTitle: string;
  fShowFooter: string;
  fShowDates: string;
  fShowAges: string;
  fMultiMarriages: string;
  fFontFactor: string;
  fLineFactor: string;
  fArrowCurvature: string;
  fNameLength: string;
  fMaleColor: string;
  fFemaleColor: string;
  fUnknownColor: string;
}

export function getCftStrings(locale: string): CftStrings {
  if (locale.startsWith('pl')) {
    return {
      titleFor: (h, w) => `CFT: ${h} i ${w}`,
      generatedOn: (d) => `Wygenerowano ${d}`,
      bornPrefix: 'ur.',
      diedPrefix: 'zm.',
      legendTitle: 'Kontekstowe Drzewa Genealogiczne — Legenda',
      husband: 'Mąż',
      wife: 'Żona',
      marriageRecorded: 'Zapisany ślub',
      marriageDateKnown: 'Znana data ślubu',
      divorceDateKnown: 'Znana data rozwodu',
      divorceRecorded: 'Zapisany rozwód',
      missingDates: 'Brakujące daty',
      previousMarriage: 'Poprzednie małżeństwo',
      subsequentMarriage: 'Kolejne małżeństwo',
      male: 'Mężczyzna',
      female: 'Kobieta',
      unknownSex: 'Nieznana płeć',
      children: 'Dzieci',
      stateNoNews: 'Brak dalszych informacji',
      stateInfant: 'Zmarłe w niemowlęctwie (< 5 lat)',
      stateMinor: 'Zmarłe jako małoletnie (5–17 lat)',
      stateAdult: 'Żyjące lub zmarłe bez zapisanych potomków',
      statePartner: 'Z partnerem, bez zapisanych potomków',
      stateDescendants: 'Z zapisanymi potomkami',
      stateAncestor: 'Bezpośredni przodek (strzałka do kolejnej pary)',
      footDotted: 'Kropkowana krawędź: brakująca data oszacowana do rysunku.',
      footPrefixes: 'Prefiksy dat: ~ szacowana, < przed, > po, ? nieznana.',
      footDashed: 'Przerywany pusty prostokąt: brak dat; kreska na krawędzi = inne małżeństwo.',
      btnLegend: 'Legenda',
      btnClose: 'Zamknij',
      btnFit: 'Dopasuj',
      btnZoomIn: 'Powiększ',
      btnZoomOut: 'Pomniejsz',
      btnFocusRoot: 'Ustaw jako osobę główną',
      coupleLabel: 'Para główna:',
      parentsCoupleNote: (name) => `${name} nie ma pełnego związku — pokazano parę rodziców.`,
      loading: 'Wczytywanie…',
      retry: 'Spróbuj ponownie',
      loadError: 'Nie udało się wczytać danych.',
      partial: 'Ograniczony zakres danych. Niektóre gałęzie mogą być niepełne.',
      selected: 'Wybrana osoba',
      noCoupleEmpty: 'Brak pełnej pary (oboje partnerzy muszą być znani) do wyrysowania CFT.',
      secTree: 'Drzewo i skala czasu',
      secDisplay: 'Wygląd i etykiety',
      secColors: 'Kolory',
      fAncestorGens: 'Pokolenia przodków',
      fMaxAge: 'Maks. zakładana długość życia (lata)',
      fAutoSpan: 'Automatyczna skala lat na pokolenie',
      fCoupleSpan: 'Lata na pokolenie (ręcznie)',
      fShowTitle: 'Pokaż tytuł',
      fShowFooter: 'Pokaż stopkę',
      fShowDates: 'Pokaż daty urodzenia i śmierci',
      fShowAges: 'Pokaż wiek',
      fMultiMarriages: 'Znaczniki innych małżeństw',
      fFontFactor: 'Skala czcionki',
      fLineFactor: 'Grubość linii',
      fArrowCurvature: 'Krzywizna strzałek',
      fNameLength: 'Skracanie słów nazwiska (znaki)',
      fMaleColor: 'Kolor mężczyzn',
      fFemaleColor: 'Kolor kobiet',
      fUnknownColor: 'Kolor nieznanej płci',
    };
  }
  if (locale.startsWith('pt')) {
    return {
      titleFor: (h, w) => `CFT de ${h} e ${w}`,
      generatedOn: (d) => `Gerado em ${d}`,
      bornPrefix: 'n.',
      diedPrefix: 'f.',
      legendTitle: 'Árvores Genealógicas Contextuais — Legenda',
      husband: 'Marido',
      wife: 'Esposa',
      marriageRecorded: 'Casamento registado',
      marriageDateKnown: 'Data de casamento conhecida',
      divorceDateKnown: 'Data de divórcio conhecida',
      divorceRecorded: 'Divórcio registado',
      missingDates: 'Datas em falta',
      previousMarriage: 'Casamento anterior',
      subsequentMarriage: 'Casamento posterior',
      male: 'Masculino',
      female: 'Feminino',
      unknownSex: 'Sexo desconhecido',
      children: 'Filhos',
      stateNoNews: 'Sem mais notícias',
      stateInfant: 'Faleceu na infância (< 5 anos)',
      stateMinor: 'Faleceu menor (5–17 anos)',
      stateAdult: 'Vivo ou falecido sem descendentes registados',
      statePartner: 'Com cônjuge mas sem descendentes registados',
      stateDescendants: 'Com descendentes registados',
      stateAncestor: 'Antepassado direto (seta para o casal seguinte)',
      footDotted: 'Extremo pontilhado: data em falta estimada para o desenho.',
      footPrefixes: 'Prefixos de data: ~ estimado, < antes, > depois, ? desconhecido.',
      footDashed: 'Caixa vazia tracejada: datas insuficientes; traço lateral por outro casamento.',
      btnLegend: 'Legenda',
      btnClose: 'Fechar',
      btnFit: 'Ajustar',
      btnZoomIn: 'Ampliar',
      btnZoomOut: 'Reduzir',
      btnFocusRoot: 'Mostrar gráfico para esta pessoa',
      coupleLabel: 'Casal raiz:',
      parentsCoupleNote: (name) => `${name} sem casal completo — a mostrar o casal dos pais.`,
      loading: 'A carregar…',
      retry: 'Tentar novamente',
      loadError: 'Não foi possível carregar os dados.',
      partial: 'Dados limitados. Alguns ramos podem estar incompletos.',
      selected: 'Pessoa selecionada',
      noCoupleEmpty: 'Nenhum casal completo encontrado para desenhar a CFT.',
      secTree: 'Árvore e escala temporal',
      secDisplay: 'Apresentação e etiquetas',
      secColors: 'Cores',
      fAncestorGens: 'Gerações de antepassados',
      fMaxAge: 'Esperança máxima de vida (anos)',
      fAutoSpan: 'Escala automática de anos por geração',
      fCoupleSpan: 'Anos por geração (manual)',
      fShowTitle: 'Mostrar título',
      fShowFooter: 'Mostrar rodapé',
      fShowDates: 'Mostrar datas',
      fShowAges: 'Mostrar idades',
      fMultiMarriages: 'Marcas de outros casamentos',
      fFontFactor: 'Fator de letra',
      fLineFactor: 'Espessura da linha',
      fArrowCurvature: 'Curvatura das setas',
      fNameLength: 'Abreviatura de nomes (caracteres)',
      fMaleColor: 'Cor masculina',
      fFemaleColor: 'Cor feminina',
      fUnknownColor: 'Cor sexo desconhecido',
    };
  }
  return {
    titleFor: (h, w) => `CFT for ${h} and ${w}`,
    generatedOn: (d) => `Generated on ${d}`,
    bornPrefix: 'b.',
    diedPrefix: 'd.',
    legendTitle: 'Contextual Family Trees — Legend',
    husband: 'Husband',
    wife: 'Wife',
    marriageRecorded: 'Marriage recorded',
    marriageDateKnown: 'Marriage date known',
    divorceDateKnown: 'Divorce date known',
    divorceRecorded: 'Divorce recorded',
    missingDates: 'Missing dates',
    previousMarriage: 'Previous marriage',
    subsequentMarriage: 'Subsequent marriage',
    male: 'Male',
    female: 'Female',
    unknownSex: 'Unknown sex',
    children: 'Children',
    stateNoNews: 'Without further news',
    stateInfant: 'Died in infancy (under 5 years)',
    stateMinor: 'Died as a minor (5–17 years)',
    stateAdult: 'Alive or died with no recorded descendants',
    statePartner: 'With partner but no recorded descendants',
    stateDescendants: 'With recorded descendants',
    stateAncestor: 'Direct ancestor (arrow to the next couple)',
    footDotted: 'Dotted endpoint: missing date estimated for drawing.',
    footPrefixes: 'Date prefixes: ~ estimated, < before, > after, ? unknown.',
    footDashed: 'Dashed empty box: insufficient dates; one edge tick per other marriage.',
    btnLegend: 'Legend',
    btnClose: 'Close',
    btnFit: 'Fit',
    btnZoomIn: 'Zoom in',
    btnZoomOut: 'Zoom out',
    btnFocusRoot: 'Show chart for this person',
    coupleLabel: 'Root couple:',
    parentsCoupleNote: (name) => `${name} has no complete couple — showing parents' couple.`,
    loading: 'Loading…',
    retry: 'Retry',
    loadError: 'Could not load family data.',
    partial: 'Limited data. Some branches may be incomplete.',
    selected: 'Selected person',
    noCoupleEmpty:
      'No complete couple (both partners known) found to render a Contextual Family Tree.',
    secTree: 'Tree & Time Scale',
    secDisplay: 'Display & Geometry',
    secColors: 'Colors',
    fAncestorGens: 'Ancestor generations',
    fMaxAge: 'Maximum assumed lifespan (years)',
    fAutoSpan: 'Automatic years per generation box',
    fCoupleSpan: 'Years per generation box (manual)',
    fShowTitle: 'Show title',
    fShowFooter: 'Show footer',
    fShowDates: 'Show birth & death dates',
    fShowAges: 'Show ages',
    fMultiMarriages: 'Previous & subsequent marriage ticks',
    fFontFactor: 'Label font scale',
    fLineFactor: 'Line thickness',
    fArrowCurvature: 'Arrow curvature',
    fNameLength: 'Name abbreviation length',
    fMaleColor: 'Male color',
    fFemaleColor: 'Female color',
    fUnknownColor: 'Unknown sex color',
  };
}
