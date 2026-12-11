// CivicClaim — полное описание проекта (RU). Генератор docx.
// R1 cover (DM-1 palette) → TOC (roman) → body (decimal). Русский текст:
// Georgia (hAnsi включён — кириллица), без отступов первой строки,
// левое выравнивание. Все цифры — из кода репозитория (llms.txt,
// world-registry.ts, programs-data.ts, README), ничего не выдумано.
"use strict";
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  Header, Footer, PageNumber, AlignmentType, HeadingLevel, WidthType,
  BorderStyle, ShadingType, TableOfContents, SectionType, NumberFormat,
  TableLayoutType, ExternalHyperlink, LevelFormat,
} = require("docx");
const fs = require("fs");

// ── Палитра: DM-1 Deep Cyan (идентичность CivicClaim) ──
const P = {
  bg: "162235", titleColor: "FFFFFF", subtitleColor: "B0B8C0",
  metaColor: "90989F", footerColor: "687078", accent: "37DCF2",
  tableHeaderBg: "1B6B7A", tableHeaderText: "FFFFFF",
  innerLine: "C8DDE2", surface: "EDF3F5",
  primary: "0A1628", body: "000000", secondary: "5A6575",
};
const FONT = { ascii: "Georgia", hAnsi: "Georgia", eastAsia: "SimSun" };
const NB = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const noBorders = { top: NB, bottom: NB, left: NB, right: NB };
const allNoBorders = { top: NB, bottom: NB, left: NB, right: NB, insideHorizontal: NB, insideVertical: NB };

// ── Текстовые помощники ──
const LINK_DOMAINS = ["civicclaim.tech", "github.com/bpecha14-ops"];
function runsFrom(text, size = 22) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
  const runs = [];
  for (const part of parts) {
    const bold = part.startsWith("**") && part.endsWith("**");
    const clean = bold ? part.slice(2, -2) : part;
    const chunks = clean.split(/(https?:\/\/[^\s,)]+)/g).filter(Boolean);
    for (const ch of chunks) {
      if (/^https?:\/\//.test(ch) && LINK_DOMAINS.some(d => ch.includes(d))) {
        runs.push(new ExternalHyperlink({
          children: [new TextRun({ text: ch.replace(/^https?:\/\//, "").replace(/\/$/, ""), style: "Hyperlink", size })],
          link: ch,
        }));
      } else {
        runs.push(new TextRun({ text: ch, bold, size, color: P.body, font: FONT }));
      }
    }
  }
  return runs.length ? runs : [new TextRun({ text: "", size, font: FONT })];
}
function body(text, opts = {}) {
  return new Paragraph({
    alignment: AlignmentType.LEFT,
    spacing: { line: 312, after: opts.after ?? 120 },
    children: runsFrom(text),
  });
}
function h1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 400, after: 160, line: 312 },
    children: [new TextRun({ text, bold: true, size: 30, color: P.primary, font: FONT })],
  });
}
function h2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 260, after: 120, line: 312 },
    children: [new TextRun({ text, bold: true, size: 26, color: P.primary, font: FONT })],
  });
}
function bullets(items, ref) {
  return items.map(t => new Paragraph({
    numbering: { reference: ref, level: 0 },
    alignment: AlignmentType.LEFT,
    spacing: { line: 300, after: 60 },
    children: runsFrom(t, 22),
  }));
}

// ── Обложка R1 (design-system, EN-оценка ширины) ──
function estimateTextWidth(text, pt) {
  let w = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0);
    const isCJK = code >= 0x4E00 && code <= 0x9FFF;
    w += isCJK ? pt * 20 : pt * 11;
  }
  return w;
}
function splitTitleLines(title, maxW, pt) {
  const words = title.split(" ");
  const lines = []; let cur = "";
  for (const wd of words) {
    const probe = cur ? cur + " " + wd : wd;
    if (estimateTextWidth(probe, pt) > maxW && cur) { lines.push(cur); cur = wd; }
    else cur = probe;
  }
  if (cur) lines.push(cur);
  if (lines.length > 1 && lines[lines.length - 1].split(" ").length === 1) {
    const last = lines.pop();
    lines[lines.length - 1] += " " + last;
  }
  return lines;
}
function calcTitleLayout(title, maxWidthTwips, preferredPt = 40, minPt = 24) {
  let pt = preferredPt, lines;
  while (pt >= minPt) {
    lines = splitTitleLines(title, maxWidthTwips, pt);
    if (lines.length <= 3) break;
    pt -= 2;
  }
  return { titlePt: pt, titleLines: lines };
}
function buildCoverR1(config) {
  const padL = 1200, padR = 800;
  const availableWidth = 11906 - padL - padR - 300;
  const { titlePt, titleLines } = calcTitleLayout(config.title, availableWidth, 40, 24);
  const titleSize = titlePt * 2;
  const SAFETY = 1200;
  const usable = 16838 - SAFETY;
  const titleH = titleLines.length * (titlePt * 23 + 200);
  const contentH = titleH + (12 * 23 + 600) + (9 * 23 + 600) + config.metaLines.length * (10 * 23 + 100) + 400 + 3 * 300;
  const remaining = Math.max(usable - contentH, 400);
  const bottomSpacing = Math.max(Math.floor(remaining * 0.45), 800);
  const topSpacing = Math.max(Math.floor(remaining * 0.45) - 200, 400);
  const accentLeft = { style: BorderStyle.SINGLE, size: 8, color: P.accent, space: 12 };
  const children = [];
  children.push(new Paragraph({ spacing: { before: topSpacing } }));
  children.push(new Paragraph({
    indent: { left: padL, right: padR }, spacing: { after: 500 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: P.accent, space: 8 } },
    children: [new TextRun({ text: config.englishLabel, size: 16, color: P.accent, font: { ascii: "Calibri", hAnsi: "Calibri" }, characterSpacing: 20 })],
  }));
  for (let i = 0; i < titleLines.length; i++) {
    children.push(new Paragraph({
      indent: { left: padL },
      spacing: { after: i < titleLines.length - 1 ? 100 : 300, line: Math.ceil(titlePt * 23), lineRule: "atLeast" },
      children: [new TextRun({ text: titleLines[i], size: titleSize, bold: true, color: P.titleColor, font: FONT })],
    }));
  }
  children.push(new Paragraph({
    indent: { left: padL, right: padR }, spacing: { after: 800 },
    children: [new TextRun({ text: config.subtitle, size: 24, color: P.subtitleColor, font: FONT })],
  }));
  for (const line of config.metaLines) {
    children.push(new Paragraph({
      indent: { left: padL + 200 }, spacing: { after: 80 },
      border: { left: accentLeft },
      children: [new TextRun({ text: line, size: 22, color: P.metaColor, font: FONT })],
    }));
  }
  children.push(new Paragraph({ spacing: { before: bottomSpacing } }));
  children.push(new Paragraph({
    indent: { left: padL, right: padR },
    border: { top: { style: BorderStyle.SINGLE, size: 2, color: P.accent, space: 8 } },
    spacing: { before: 200 },
    children: [
      new TextRun({ text: config.footerLeft, size: 16, color: P.footerColor, font: { ascii: "Arial", hAnsi: "Arial" } }),
      new TextRun({ text: "                                        " }),
      new TextRun({ text: config.footerRight, size: 16, color: P.footerColor, font: { ascii: "Arial", hAnsi: "Arial" } }),
    ],
  }));
  return [new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: allNoBorders,
    rows: [new TableRow({
      height: { value: 16838, rule: "exact" },
      children: [new TableCell({ shading: { type: ShadingType.CLEAR, fill: P.bg }, borders: noBorders, verticalAlign: "top", children })],
    })],
  })];
}

// ── Таблицы ──
function dataTable(header, rows, widths) {
  const cellMargins = { top: 60, bottom: 60, left: 120, right: 120 };
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 2, color: P.tableHeaderBg },
      bottom: { style: BorderStyle.SINGLE, size: 2, color: P.tableHeaderBg },
      left: NB, right: NB,
      insideHorizontal: { style: BorderStyle.SINGLE, size: 1, color: "D0D0D0" },
      insideVertical: NB,
    },
    rows: [
      new TableRow({
        tableHeader: true, cantSplit: true,
        children: header.map((t, i) => new TableCell({
          children: [new Paragraph({ children: [new TextRun({ text: t, bold: true, size: 20, color: P.tableHeaderText, font: FONT })] })],
          shading: { type: ShadingType.CLEAR, fill: P.tableHeaderBg },
          margins: cellMargins,
          width: { size: widths[i], type: WidthType.PERCENTAGE },
        })),
      }),
      ...rows.map((r, ri) => new TableRow({
        cantSplit: true,
        children: r.map((t, i) => new TableCell({
          children: [new Paragraph({ spacing: { line: 276 }, children: runsFrom(t, 20) })],
          shading: ri % 2 === 0 ? { type: ShadingType.CLEAR, fill: P.surface } : { type: ShadingType.CLEAR, fill: "FFFFFF" },
          margins: cellMargins,
          width: { size: widths[i], type: WidthType.PERCENTAGE },
        })),
      })),
    ],
  });
}
function tableTitle(text) {
  return new Paragraph({
    keepNext: true, spacing: { before: 160, after: 80 },
    children: [new TextRun({ text, bold: true, size: 21, color: P.primary, font: FONT })],
  });
}

// ══════════════════════════ СОДЕРЖАНИЕ ══════════════════════════
const content = [];

// ── 1. Резюме ──
content.push(h1("1. Резюме проекта"));
content.push(body("**CivicClaim (CivicClaim OS)** — бесплатная некоммерческая веб-платформа, которая помогает людям найти и получить деньги и льготы, положенные им по официальным государственным программам: невостребованное имущество, потерянные пенсии, налоговые кредиты, возвраты и компенсационные фонды. Каталог охватывает **74 верифицированные программы в 28 странах** и опирается на **66 официальных источников-реестров** — центральные банки, казначейства, страховые и пенсионные фонды, регуляторы ценных бумаг. Платформа отслеживает **186 миллиардов долларов** невостребованных денег в мире; каждая запись несёт официальную ссылку на источник и дату последней проверки. Правило проекта выражено в одной фразе: **«Нет источника — нет результата»**."));
content.push(body("Сервис бесплатен навсегда для частных лиц: у сайта нет аккаунтов, проверка права на выплату выполняется в браузере посетителя, ответы нигде не хранятся и не продаются. Для организаций (банки, HR-платформы, администраторы льгот, службы правовой помощи) предусмотрен платный доступ к API того же каталога. Код проекта открыт: github.com/bpecha14-ops/recovery-os. Основатель — Богдан Овчинников (соло-проект, Кропивницкий, Украина)."));
content.push(tableTitle("Таблица 1. Проект в цифрах и фактах"));
content.push(dataTable(
  ["Параметр", "Значение"],
  [
    ["Название", "CivicClaim (CivicClaim OS)"],
    ["Домен", "https://civicclaim.tech (основной production-URL; старые адреса деплоя 308-редиректят на него)"],
    ["Основатель", "Богдан Овчинников (solo founder, Кропивницкий, Украина)"],
    ["Статус", "Некоммерческий проект; открыто помечен как pre-launch, ведётся публичный changelog найденных и исправленных ошибок"],
    ["Покрытие", "74 верифицированные программы, 28 стран, 66 официальных источников"],
    ["World Library", "50 рынков (40 в статусе live, 11 в исследовании) с реестрами невостребованных денег"],
    ["Отслеживаемая сумма", "$186 млрд верифицированных невостребованных средств (нижние границы, только оценённые рынки)"],
    ["Цена", "Бесплатно навсегда для физлиц; институции платят за API-доступ (sandbox бесплатно, production по заявке)"],
    ["Приватность", "Без аккаунтов и cookies; проверка права — в браузере; имена и файлы не передаются на сервер"],
    ["Данные", "Открытый CSV/JSON API без ключей; лицензия CC BY 4.0 (компиляция и метаданные)"],
    ["Код", "Открытый исходный код — github.com/bpecha14-ops/recovery-os"],
    ["Языки интерфейса", "Английский (источник истины) + русская бета (машинный перевод, помечен в футере); AI-гид отвечает на любом языке"],
  ],
  [28, 72],
));

// ── 2. Проблема ──
content.push(h1("2. Проблема: деньги, которые никто не забирает"));
content.push(body("В мире накоплены сотни миллиардов долларов законно принадлежащих людям денег, которые никто не забирает, потому что люди о них не знают или не знают, как их востребовать. Масштаб подтверждён официальными раскрытиями: в США только невостребованное имущество в штатах составляет **$100–150 млрд** (по данным NAUPA, каждый седьмой американец имеет ждущие его деньги; официальное число записей в списках — каждый десятый); зрелых сберегательных облигаций — **$29,7 млрд**; невостребованный налоговый кредит EITC — **$11+ млрд ежегодно** (примерно каждый пятый имеющий право работник его не получает). В Великобритании потерянные пенсионные накопления оцениваются в **£31,1 млрд**, в Австралии невостребованные суперпенсии — **A$21,2 млрд** (ATO), в Канаде невостребованные банковские балансы — **C$1,6 млрд** (Bank of Canada)."));
content.push(body("Проблема не в отсутствии реестров — почти в каждой стране есть официальный сервис поиска. Проблема в фрагментации: реестры разрозненны по ведомствам и странам, правила программ написаны юридическим языком, сроки подачи ограничены, а человек, сменивший страну проживания или работы, не знает даже, в каких юрисдикциях ему искать. На этот вакуум приходят платные посредники — «finder's fee»-компании, берущие 10–25% от суммы, которую человек мог бы получить бесплатно на официальном сайте. Растёт и число мошеннических «агентств возврата», эксплуатирующих именно эту неосведомлённость."));
content.push(body("Отдельный слой проблемы — доверие к информации о деньгах. Ответы генерируют поисковики и AI-ассистенты, но их сведения о локальных программах часто устарели или выдуманы: суммы и правила меняются, и ни поисковик, ни языковая модель не отвечают за то, что человек подаст заявку по несуществующим правилам. Нужен слой, где каждый факт проверяем: кто источник, когда проверено, когда данные устаревают."));

// ── 3. Решение ──
content.push(h1("3. Решение: навигатор прав с источником и датой"));
content.push(body("CivicClaim — это слой верифицированных прав поверх официальных реестров. Платформа не выдает деньги и не выступает посредником: она сообщает человеку, **что** ему положено, **по какому официальному источнику** это проверено, **когда** проверено и **какой следующий шаг**. Если у записи нет источника — она не попадает в каталог («нет источника — нет результата»). Устаревшие записи автоматически скрываются до момента повторной проверки, поэтому посетитель физически не видит просроченных правил."));
content.push(body("Проверка права на выплату строится на **детерминированных правилах, а не на AI**: eligibility-визард задает несколько вопросов и вычисляет результат по открытым правилам программы прямо в браузере. Искусственный интеллект в проекте занимает строго отведённое место — это гид Goldie, который объясняет уже проверенный текст каталога и отвечает на вопросы о невостребованных деньгах, но никогда не решает, имеет ли человек право на выплату."));
content.push(body("Шесть принципов проекта, сформулированных в его методологии:"));
content.push(...bullets([
  "**Только официальные источники** — каждый факт ведёт к правительственному реестру или ведомству, никогда к платному посреднику.",
  "**Детерминированные правила решают eligibility** — не языковая модель; AI только объясняет то, что уже проверено.",
  "**Устаревшее скрывается автоматически** — запись с истёкшей датой проверки исчезает с сайта до реверификации.",
  "**Каждый пакет подписывается именным локальным верификатором** — человеком, который отвечает за точность данных своей страны (механизм анонсирован, подписи в процессе подключения).",
  "**Строгие границы** — платформа даёт информацию, но не юридические советы; сложные случаи направляются в бесплатную локальную юридическую помощь.",
  "**Приватность на уровне архитектуры** — без аккаунтов, без cookies, вычисления в браузере.",
], "list-principles"));

// ── 4. Продукт и инструменты ──
content.push(h1("4. Продукт и инструменты"));
content.push(body("Сайт — это не лендинг, а работающий продукт из восьми инструментов. Ключевая особенность всех вычислений — они происходят на стороне посетителя: файлы загружаются в браузер, имена вводятся в браузере, и на сервер не уходит ничего, кроме анонимных счётчиков."));
content.push(tableTitle("Таблица 2. Инструменты платформы"));
content.push(dataTable(
  ["Инструмент", "Что делает"],
  [
    ["Каталог программ", "74 верифицированные программы с поиском, фильтрами по стране и категории; у каждой карточки — официальная ссылка, дата проверки и срок действия"],
    ["Страницы программ", "74 статически сгенерированные страницы /programs/[country]/[name] с правилами, суммами, дедлайнами и шагами подачи"],
    ["Eligibility-визард", "Анонимная проверка права на выплату: несколько вопросов, детерминированные правила, вычисление в браузере"],
    ["CSV-сканер", "Загрузка выгрузки покупок (CSV/TSV): парсинг и сопоставление с открытыми class-action-сеттлментами, IEEPA-возвратами тарифов и duty-drawback — целиком в браузере, файл никогда не загружается на сервер"],
    ["Браузер сеттлментов", "Открытые иски с дедлайнами, размерами фондов и прямыми ссылками на назначенных судом администраторов"],
    ["IEEPA-калькулятор", "Оценка возврата тарифов для импортёров со статутными процентами (в демо-сценарии $120K входа → $123,044 возврата)"],
    ["World Library", "Реестр 50 рынков и 66+ официальных баз невостребованных денег: человек вводит имя (только в браузере), выбирает страны, где жил, работал и держал счета, и получает персональный чек-лист официальных реестров"],
    ["AI-гид Goldie", "Золотая монета-помощник: контекстные подсказки по разделу, чат на любом языке (бэкенд на Z.ai/GLM); переписка не хранится"],
  ],
  [24, 76],
));

// ── 5. Данные и покрытие ──
content.push(h1("5. Данные и покрытие"));
content.push(body("Каталог структурирован как **Rights Packs** — машиночитаемые пакеты прав с одинаковым набором полей: страна, ведомство, категория, сумма, дедлайн, ссылка на источник (source_url), дата проверки (checked_at) и срок действия (valid_until). Статус каждой записи вычисляется автоматически: valid_until >= сегодня → live, иначе expired — и просроченные записи скрываются из выдачи. Категории в каталоге распределены так: льготы и пособия (34 программы), пенсии (11), невостребованное имущество (10), здравоохранение (7), налоговые кредиты (4), компенсации (3), возвраты (2), жильё (2), стихийные бедствия (1)."));
content.push(tableTitle("Таблица 3. Крупнейшие верифицированные рынки"));
content.push(dataTable(
  ["Рынок", "Объём", "Оператор реестра"],
  [
    ["США — невостребованное имущество в штатах", "$100–150 млрд", "NAUPA / state treasurers (missingmoney.com)"],
    ["США — зрелые сберегательные облигации", "$25–30 млрд", "U.S. Treasury (treasurydirect.gov)"],
    ["Великобритания — потерянные пенсии и счета", "£31,1 млрд", "My Lost Account / NS&I"],
    ["Австралия — невостребованные суперпенсии", "A$21,2 млрд", "ATO Moneysmart"],
    ["США — невостребованный EITC", "$11+ млрд/год", "IRS"],
    ["Канада — невостребованные балансы", "C$1,6 млрд", "Bank of Canada"],
  ],
  [40, 20, 40],
));
content.push(body("География World Library — 50 рынков на четырёх регионах: Америки (США, Канада, Бразилия, Чили, Колумбия, Мексика), Европа (Великобритания, Ирландия, Франция, Германия, Швейцария, Италия, Бельгия, Швеция, Украина), Азия-Тихоокеанский регион (Австралия, Индия, Япония, Корея, Гонконг, Новая Зеландия, Малайзия, Филиппины, Индонезия), Африка и Ближний Восток (ЮАР, Кения, Нигерия, Гана, Египет, ОАЭ, Саудовская Аравия, Бахрейн, Катар, Кувейт, Оман, Ирак, Иран, Палестина, Иордания, Ливан, Марокко, Алжир, Тунис, Турция). Каждая запись реестра верифицирована по публикациям самого регулятора. Полный каталог доступен как открытые данные: CSV и JSON API без ключей и регистрации (74 пакета + схема + поисточникная таблица лицензий), данные под лицензией CC BY 4.0."));

// ── 6. Методология ──
content.push(h1("6. Методология верификации"));
content.push(body("Методологическая страница /method честно описывает, из чего складывается головная цифра $186 млрд: нижние границы, только оценённые рынки, каждая цифра ведёт к официальному раскрытию (NAUPA, Treasury, ATO, Bank of Canada и т. д.). Заголовочные оценки помечаются как диапазоны, а не точные числа; суммы в карточках программ всегда цитируются в формулировке источника."));
content.push(body("Жизненный цикл пакета прав: программа обнаруживается в официальном источнике → вносится с source_url, checked_at и valid_until → публикуется → по истечении valid_until автоматически скрывается → возвращается только после повторной проверки. Следующий шаг системы — **именные локальные верификаторы**: жители соответствующих стран, подписывающие пакеты своей юрисдикции под собственным именем. Механизм объявлен на странице данных (статус подписей — PENDING), и это честно отражено в интерфейсе: у неподписанных записей поле verifier равно null."));
content.push(body("Обработка ошибок тоже публична: сайт ведёт changelog найденных и исправленных ошибок, а форма «Report an error» открывает черновик письма в почтовом клиенте пользователя — репорты не попадают ни в какие списки рассылки. Идеология зафиксирована на странице Impact: «честность по дизайну» — помеченный pre-launch статус и открытая лента исправлений вместо маркетингового совершенства."));

// ── 7. Приватность и безопасность ──
content.push(h1("7. Приватность и безопасность"));
content.push(body("Приватность — не политика, а архитектура. У сайта нет аккаунтов и cookies отслеживания; проверка права, сканер CSV и поиск в World Library выполняются в браузере: имя человека, его выгрузка покупок и ответы визарда физически не покидают устройство. Страница /privacy перечисляет, что собирается и что — нет, в явной форме."));
content.push(tableTitle("Таблица 4. Обещание приватности → реализация"));
content.push(dataTable(
  ["Обещание", "Реализация в коде"],
  [
    ["Имена не передаются на сервер", "World Library использует имя только в браузере; на сервер уходит лишь список кодов стран (HTTPS), который не хранится"],
    ["Файлы не загружаются", "Сканер парсит CSV/TSV в браузере; на сервер уходят два целых числа — строк распарсено и совпадений найдено"],
    ["Нет cookies отслеживания", "Ни один cookie не устанавливается; выбор языка хранится в localStorage, аналитика — cookieless"],
    ["Аналитика — только агрегаты", "Cookieless-слой на Prisma: просмотры по маршрутам, класс реферера (включая отдельный класс AI-движков), страна из Accept-Language, IP обрезается до первых двух октетов до любого использования; сырые строки удаляются через 90 дней"],
    ["Переписка с AI не хранится", "Текст сообщения уходит провайдеру модели (Z.ai/GLM) для генерации ответа и не сохраняется ни в БД, ни в логах аналитики (только счётчик сообщений)"],
    ["Запросы не продаются", "Институциональные заявки используются только для переписки; индивидуальные запросы никогда не продаются и не используются для рассылок"],
  ],
  [32, 68],
));
content.push(body("Техническая безопасность: строгий CSP (default-src 'self', запрет фреймов и внешних скриптов), X-Frame-Options DENY, HSTS с preload, Referrer-Policy strict-origin-when-cross-origin, Permissions-Policy отключает камеру, микрофон и геолокацию. Шрифты self-hosted — сайт не делает ни одного внешнего запроса после загрузки страницы, кроме инициированного пользователем AI-чата и анонимных счётчиков событий. Это проверяется в devtools браузера."));

// ── 8. Технологии ──
content.push(h1("8. Технологии и архитектура"));
content.push(body("Проект — single-repo Next.js-приложение с открытым кодом, деплоится как standalone-сборка; младшие URL деплоя 308-редиректят на основной домен. Архитектурный принцип — «дёшево и проверяемо»: SQLite вместо управляемой БД, статическая генерация 74 страниц программ, серверные API только для счётчиков и AI-чата."));
content.push(tableTitle("Таблица 5. Технологический стек"));
content.push(dataTable(
  ["Слой", "Технологии"],
  [
    ["Фреймворк", "Next.js 16 (App Router, standalone output), React 19, TypeScript"],
    ["UI", "Tailwind CSS + shadcn/ui, тёмная тема «Depth & Glass» (v8–v9): параллакс night-city, стеклянные панели, аватар Goldie — золотая монета"],
    ["Данные", "Prisma 6 + SQLite (в serverless — /tmp с graceful degradation); модели WaitlistEntry, ScanRun, PageEvent"],
    ["i18n", "Словарная архитектура: английский — источник истины, русская бета — машинный перевод с пометкой; новый язык = файл словаря, без переписывания"],
    ["AI", "Z.ai SDK (GLM): гид Goldie с системным промптом из живой базы программ; деградация без провайдера — детерминированные инструменты работают без LLM"],
    ["Open data", "GET /api/open-data/csv (74 пакета), /packages (facts.json), /schema; без ключей, кэш 1 час + stale-while-revalidate"],
    ["Аналитика", "Cookieless слой: клиентский beacon sendBeacon → POST /api/events → Prisma PageEvent; дашборд /admin по ADMIN_TOKEN (fail-closed); класс реферера распознаёт AI-движки (ChatGPT, Perplexity, Copilot, Gemini)"],
    ["SEO/GEO", "llms.txt + llms-full.txt для AI-краулеров, JSON-LD (Organization, WebSite, WebApplication, FAQPage), IndexNow для мгновенного переобхода, sitemap на 84 URL, явный allowlist AI-ботов"],
  ],
  [18, 82],
));

// ── 9. Видимость ──
content.push(h1("9. Видимость: машинный слой и измерение"));
content.push(body("Дистрибуция проекта строится по той же логике, что и продукт: ответчики на вопросы о деньгах — это поисковики и AI-ассистенты, поэтому сайт в первую очередь сделан читаемым для них. Готов машинный фундамент: файлы llms.txt для AI-краулеров, структурированные данные JSON-LD со всеми фактами из открытого слоя, IndexNow-пинг для мгновенного переобхода Bing/Yandex/Seznam, явный allowlist AI-ботов и sitemap на 84 страницы. Всё это уже в продакшн-ветке."));
content.push(body("Человеческий слой — упоминания там, где движки ищут подтверждения: Reddit (r/unclaimedmoney, r/personalfinance — с обязательным раскрытием «I built this»), YouTube-демо живой проверки, Quora, GitHub awesome-списки, каталоги запусков (Product Hunt, Civic Tech Field Guide, Uneed, SaaSHub, BetaList). Детальный план с ценами и приоритетами — в документах «Visibility Kit» и «Analytics and Platforms» (декабрь 2026). Ключевая позиционная фраза, которую повторяют все упоминания: «CivicClaim — бесплатный сайт, который находит деньги, которые государство вам должно»."));
content.push(body("Эффект измеряется, а не угадывается: в cookieless-аналитике рефереры классифицируются по каналам, и трафик, пришедший из ChatGPT, Perplexity, Copilot или Gemini, попадает в отдельный класс «AI answer engines» — это прямой счётчик GEO-прогресса. Приватный дашборд /admin показывает воронку (просмотры → поиск по каталогу → запуск сканера → открытие claim-диалога → регистрация), топ-маршруты, страны, устройства и 30-дневную динамику."));

// ── 10. Бизнес-модель ──
content.push(h1("10. Бизнес-модель"));
content.push(body("Модель двусторонняя и сформулирована без двусмысленности: **физлица не платят никогда** — ни сейчас, ни после выхода из pre-launch. Монетизация — институциональный API-доступ к тому же верифицированному каталогу (страница /business): sandbox бесплатно, production-доступ по заявке, публичной цены нет — механика доступа описана явно, чтобы никто не гадал."));
content.push(tableTitle("Таблица 6. Целевые аудитории B2B"));
content.push(dataTable(
  ["Аудитория", "Ценность API"],
  [
    ["Банки и финтехи", "Помощь клиентам в поиске спящих счетов, невостребованных депозитов и возвратов — retention с общественной пользой, на официальных реестрах, а не на скрейпах"],
    ["Работодатели и HR-платформы", "Перед налоговым сезоном — показать сотрудникам причитающиеся кредиты и льготы (EITC, SNAP, локальные программы) с официальными ссылками и без передачи персональных данных"],
    ["Администраторы льгот и страховщики", "Отслеживание правил и дедлайнов официальных программ по рынкам — с метаданными свежести: видно, когда цифра проверялась по источнику"],
    ["Legal aid, библиотеки и соцслужбы", "Инструмент для консультантов, помогающих людям найти положенные выплаты"],
  ],
  [30, 70],
));
content.push(body("Ранние коммерческие каналы (унаследованы от MVP-этапа и развиваются параллельно каталогу): class-action сеттлменты, возвраты IEEPA-тарифов, duty-drawback и фрахт-аудиты для малого бизнеса; в MVP-прайсинге были опробованы success-fee 12% и подписка $99/мес. Развитие некоммерческого статуса открывает грантовый канал продвижения: Google Ad Grants (до $10 000/мес поисковой рекламы) и Microsoft Ad Grants ($3 000/мес) — по сумме это на порядки больше любого платного размещения в каталогах."));
content.push(body("Три фазы роста, объявленные на странице /about: фаза 1 — льготы, компенсации, налоговые кредиты, возвраты и невостребованное имущество (домены, где официальных открытых данных больше всего, а неправильный ответ легче всего поймать); фаза 2 — стабильные хорошо документированные источники с длинными сроками уведомления; фаза 3 — земельные права, только с именным локальным юристом-партнёром и только как пилот одной страны, никогда как всемирное обещание."));

// ── 11. Аудитория ──
content.push(h1("11. Аудитория и сценарии использования"));
content.push(body("Ядро аудитории — люди, у которых есть законные деньги «на полке», но нет знания о них. Сценарии: человек ищет, должно ли ему государство что-то («unclaimed money в моём имени»); семья разбирает документы умершего родственника и ищет потерянные пенсии и полисы; работник с низким доходом не знает, что имеет право на EITC или SNAP; мигрант, живший в нескольких странах, получает чек-лист реестров каждой из них; импортёр после судебного решения по тарифам оценивает свой возврат IEEPA; малого бизнеса проверяет выгрузку покупок на открытые сеттлменты."));
content.push(body("Вторичная аудитория — те, кто помогает первым: консультанты бесплатной юридической помощи, библиотеки, соцслужбы, журналисты, пишущие о невостребованных деньгах, и сами ведомства, которым нужен независимый слой проверки понимания их программ. Для всех них работают одни и те же гарантии: источник и дата на каждом ответе, отсутствие аккаунтов, отсутствие посреднических комиссий."));

// ── 12. Портфель ──
content.push(h1("12. Портфель: смежные продукты основателя"));
content.push(body("CivicClaim — первый продукт портфеля основателя; рядом развиваются два смежных, и их каналы продвижения намеренно разведены, чтобы бюджеты и аудитории не смешивались. **GrantPro AI** (pre-launch, коммерческий) — платформа, которая до подачи заявки проверяет, стоит ли подавать грантовую заявку: fit-check по данным реально профинансированных проектов; его каналы — AI-каталоги (Toolify, TAAFT), Product Hunt и обзорные площадки. **Steady** (ранняя стадия) — защита малых организаций от AI-атак, начиная с теста, показывает ли AI-агент в почтовом ящике подчинение скрытым инструкциям; его канал — Show HN и security-сообщества. Направление тренировки таково: одно упоминание — один продукт; история портфеля живёт на About-страницах, не в комментариях."));

// ── 13. История ──
content.push(h1("13. История и текущий статус"));
content.push(body("Проект вырос из MVP «RecoveryOS» — аутсорсингового «отдела взысканий» для малого бизнеса (сканер покупок, матчащий открытые class-action фонды, IEEPA-возвраты и drawback), собранного в одной странице с полным циклом верификации: демо-сценарий находил $47–52K на 14 строках демо-CSV, заявки писались в SQLite. Рыночное исследование из 14 нишевых гипотез (11 убито по конкуренции и регуляторике) вывело на IEEPA-возвраты и далее — к пониманию, что тот же движок правил и источников масштабируется на глобальную задачу невостребованных денег. Так RecoveryOS превратился в CivicClaim: от B2B-взысканий к бесплатному общественному навигатору прав в 28 странах."));
content.push(body("Текущий статус — честный pre-launch: каталог и инструменты работают, машинный слой видимости (llms.txt, JSON-LD, IndexNow) задеплоен, cookieless-аналитика с дашбордом /admin реализована и протестирована (сборка чистая, smoke-тесты пройдены), ведётся публичный changelog. Сайт пережил девять версий дизайна; текущая тема «Depth & Glass» — тёмный финтех-стиль с параллакс-городом и аватаром Goldie — прошла QA-пакеты из 16 проверок (мобильная адаптивность 375px, reduced-motion, ноль JS-ошибок на всех маршрутах)."));

// ── 14. Дорожная карта ──
content.push(h1("14. Дорожная карта"));
content.push(tableTitle("Таблица 7. Приоритеты развития"));
content.push(dataTable(
  ["Горизонт", "Задача", "Статус/заметка"],
  [
    ["Ближний (недели)", "Деплой аналитики и /admin на production; настройка ADMIN_TOKEN", "Код готов и протестирован, ждёт deploy"],
    ["Ближний (недели)", "Запуски в каталогах: Civic Tech Field Guide, awesome-lists GitHub, Uneed (free), Product Hunt (Charity & Giving)", "План и тексты — в Visibility Kit и Analytics & Platforms"],
    ["Средний (1–2 мес)", "Именные локальные верификаторы: первые подписанные пакеты", "Механизм объявлен, поле verifier = null до подписи"],
    ["Средний (1–2 мес)", "G2/Capterra профили, Show HN-пост, Reddit-история с раскрытием", "После первых реальных пользователей"],
    ["Средний (2–6 мес)", "Некомерческая регистрация → заявки на Google Ad Grants ($10K/мес) и Microsoft Ad Grants ($3K/мес)", "Крупнейший канал продвижения из возможных"],
    ["Длинный", "Фаза 2 каталога (стабильные документированные источники); фаза 3 — пилот земельных прав с юристом-партнёром одной страны", "Сформулировано на /about"],
    ["Длинный", "Локали сверх EN+RU (архитектура готова: язык = словарь); GrantPro AI launch; Steady demo", "По мере роста аудитории"],
  ],
  [20, 50, 30],
));

// ── 15. Ссылки ──
content.push(h1("15. Ссылки и артефакты"));
content.push(tableTitle("Таблица 8. Где что смотреть"));
content.push(dataTable(
  ["Артефакт", "Адрес / путь"],
  [
    ["Живой сайт", "https://civicclaim.tech"],
    ["Открытый код", "https://github.com/bpecha14-ops/recovery-os"],
    ["Описание для AI-краулеров", "https://civicclaim.tech/llms.txt и /llms-full.txt"],
    ["Открытые данные", "https://civicclaim.tech/data (CSV/JSON API без ключей, CC BY 4.0)"],
    ["Методология", "https://civicclaim.tech/method"],
    ["Покрытие по странам", "https://civicclaim.tech/coverage"],
    ["Для организаций (API)", "https://civicclaim.tech/business"],
    ["Дашборд аналитики", "https://civicclaim.tech/admin (по ADMIN_TOKEN)"],
    ["Документы комплекта", "Visibility Kit; Analytics and Platforms (декабрь 2026) — в download/"],
  ],
  [34, 66],
));

// ══════════════════════════ ДОКУМЕНТ ══════════════════════════
const pgSize = { width: 11906, height: 16838 };
const pgMargin = { top: 1440, bottom: 1440, left: 1701, right: 1417 };
const runningHeader = new Header({
  children: [new Paragraph({
    alignment: AlignmentType.RIGHT,
    border: { bottom: { style: BorderStyle.SINGLE, size: 2, color: P.innerLine, space: 4 } },
    children: [new TextRun({ text: "CivicClaim — полное описание проекта", size: 16, color: P.secondary, font: FONT })],
  })],
});
const pageFooter = new Footer({
  children: [new Paragraph({
    alignment: AlignmentType.CENTER,
    children: [new TextRun({ children: [PageNumber.CURRENT], size: 18, color: P.secondary, font: FONT })],
  })],
});

const doc = new Document({
  styles: {
    default: {
      document: {
        run: { font: FONT, size: 22, color: "000000" },
        paragraph: { spacing: { line: 312 } },
      },
      heading1: {
        run: { font: FONT, size: 30, bold: true, color: P.primary },
        paragraph: { spacing: { before: 400, after: 160, line: 312 } },
      },
      heading2: {
        run: { font: FONT, size: 26, bold: true, color: P.primary },
        paragraph: { spacing: { before: 260, after: 120, line: 312 } },
      },
    },
  },
  numbering: {
    config: [{
      reference: "list-principles",
      levels: [{
        level: 0, format: LevelFormat.DECIMAL, text: "%1.",
        alignment: AlignmentType.LEFT,
        style: { paragraph: { indent: { left: 720, hanging: 360 } } },
      }],
    }],
  },
  sections: [
    { // Обложка — поля 0, без номеров
      properties: { page: { size: pgSize, margin: { top: 0, bottom: 0, left: 0, right: 0 } } },
      children: buildCoverR1({
        title: "CivicClaim — полное описание проекта",
        subtitle: "Бесплатный некоммерческий навигатор официальных выплат: миссия, продукт, данные, технологии, модель",
        englishLabel: "CIVICCLAIM PROJECT DOSSIER",
        metaLines: [
          "74 программы · 28 стран · 66 официальных источников",
          "$186 млрд отслеживаемых невостребованных средств",
          "Открытый код · CC BY 4.0 · приватность на уровне архитектуры",
        ],
        footerLeft: "civicclaim.tech",
        footerRight: "Декабрь 2026",
      }),
    },
    { // Оглавление — римские номера
      properties: {
        type: SectionType.NEXT_PAGE,
        page: { size: pgSize, margin: pgMargin, pageNumbers: { start: 1, formatType: NumberFormat.LOWER_ROMAN } },
      },
      children: [
        new Paragraph({
          spacing: { before: 200, after: 240 },
          children: [new TextRun({ text: "Содержание", bold: true, size: 30, color: P.primary, font: FONT })],
        }),
        new TableOfContents("Содержание", { hyperlink: true, headingStyleRange: "1-2" }),
      ],
    },
    { // Тело — десятичные номера с 1
      properties: {
        type: SectionType.NEXT_PAGE,
        page: { size: pgSize, margin: pgMargin, pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL } },
      },
      headers: { default: runningHeader },
      footers: { default: pageFooter },
      children: content,
    },
  ],
});

Packer.toBuffer(doc).then((buf) => {
  fs.mkdirSync("/home/z/my-project/download", { recursive: true });
  fs.writeFileSync("/home/z/my-project/download/CivicClaim_Project_Description.docx", buf);
  console.log("OK: docx written,", buf.length, "bytes");
});
