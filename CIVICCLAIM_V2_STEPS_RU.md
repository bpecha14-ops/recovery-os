# CivicClaim v2: что сделано и что доделать вручную

Дата: 2026-12-20. Репозиторий локально: ветка `main`, коммит `da4ff5a`
«feat(infrastructure): verified statutory infrastructure - source health, rule
pack export, embeddable widget, cross-model audit» (108 файлов) и следующий за
ним коммит с этим файлом. **В GitHub ничего не отправлено**: в песочнице нет
учётных данных (`git push` → `could not read Username for 'https://github.com'`),
`gh` не установлен. Переименование репозитория через API поэтому не выполнялось.

## 1. Отправить коммит и задеплоить

```bash
cd <локальная копия репозитория>
git push origin main          # никогда не используйте --force
```

Vercel собирает `main` автоматически (зависимости не менялись: `bun.lock` и
`package-lock.json` без изменений, новых пакетов нет). Проверить после деплоя:

```bash
for p in / /health /embed /audit /audit/report.json /audit/scenarios.json \
         /widget /widget/US /data/civicclaim-rules.v1.json \
         /schemas/civicclaim-rules.v1.schema.json; do
  curl -s -o /dev/null -w '%{http_code}  %{content_type}\n' "https://civicclaim.tech$p"
done
# ожидание: 200 везде, кроме /audit/report.json -> 404 {"status":"pending"}
# /widget/ZZ -> 404; frame-ancestors * есть только у /widget*, у остальных 'none'
```

## 2. Запустить кросс-модельный аудит (Groq) — единственный шаг, который уберёт «Pending» с /audit

1. GitHub → репозиторий → Settings → Secrets and variables → Actions →
   **New repository secret** → имя `GROQ_API_KEY`, значение — ключ Groq.
2. Actions → **run-benefits-audit** → **Run workflow** (ветка `main`).
3. Воркфлоу проверит сценарии без сети, опросит модели, вычислит отчёт и
   закоммитит `data/audits/benefits-hallucination-<YYYY-MM>.json` только если он
   изменился; лог и отчёт сохраняются артефактом `benefits-audit-run`.
4. После деплоя `/audit` покажет реальные цифры. До этого на странице честно
   стоит «Pending live cross-model run (workflow ready)». Подробности — в
   `RUN_CIVICCLAIM_AUDIT_RU.md`.

Ключ не печатать и не коммитить. Токен GitHub, который вы вставляли в чат,
в этой сессии агенту недоступен (не сохранён и не использован); так как он
передавался открытым текстом, отзовите его и выпустите новый (Settings →
Developer settings → Personal access tokens).

## 3. Получить снапшот /health из сети GitHub (а не из песочницы)

Коммит содержит базовый снапшот `data/source-health.json`, сделанный из
песочницы (`runEnvironment: "local"`): часть «unreachable» (таймауты, DNS, TLS)
может отражать сеть песочницы, а не сайты. Actions → **check-sources** →
**Run workflow** — прогон на раннере GitHub перезапишет файл только если
какой-то статус сменился, и страница покажет «GitHub Actions». Расписание
воркфлоу — каждый понедельник 04:17 UTC.

## 4. Переименовать репозиторий в `bpecha14-ops/civicclaim`

Прав на administration у агента нет, поэтому вручную:

1. GitHub → репозиторий → Settings → General → **Repository name** → введите
   `civicclaim` → **Rename**. Ветка `main` не переименовывается, история
   коммитов не переписывается.
2. На главной странице репозитория → **About** (шестерёнка справа) →
   Description: `CivicClaim — browser-local statutory rights & benefits eligibility engine (CC BY 4.0 data, MIT code)`;
   Website: `https://civicclaim.tech`.
3. Локально:

```bash
git remote set-url origin https://github.com/bpecha14-ops/civicclaim.git
git remote -v
# старый slug и старый хост деплоя -> новые, во всех активных ссылках:
git grep -lIE 'bpecha14-ops/recovery-os|recovery-os-one\.vercel\.app' \
  | xargs sed -i -E 's#bpecha14-ops/recovery-os#bpecha14-ops/civicclaim#g; \
                     s#recovery-os-one\.vercel\.app#civicclaim.tech#g'
npm test && npm run lint && npx tsc --noEmit   # тесты сканируют README и llms.txt
git commit -am "docs: repository renamed to bpecha14-ops/civicclaim"
git push origin main
```

Файлы, где сейчас стоит старый slug или хост (15): `CIVICCLAIM_PROGRESS.md`,
`worklog.md`, `public/llms.txt`, `public/llms-full.txt`, `src/lib/site.ts`,
`src/components/civic/{site-chrome,site-footer,report-error}.tsx`,
`src/app/(site)/{about,contribute,data}/page.tsx`,
`src/lib/i18n/dictionaries/sections/civic.ts`,
`scripts/{generate_project_docx,lightcone_application,project_description_doc}.js`.

4. Проверить после переименования: `curl -sI https://github.com/bpecha14-ops/recovery-os`
   (должен отдать перенаправление на новый адрес), `git ls-remote origin` по
   новому URL, затем любой push должен снова вызвать деплой Vercel и
   `https://civicclaim.tech` должен отвечать 200. Если интеграция Vercel
   отвязалась: Project → Settings → Git → подключить `bpecha14-ops/civicclaim`.

## 5. Результаты проверок (реальные выводы команд, локально)

| Проверка | Результат |
| --- | --- |
| `npx tsc --noEmit` | exit 0 |
| `npm run lint` | exit 0 |
| `npm test` | 11 файлов, **182 passed** (79 прежних + 103 новых) |
| `node scripts/export-rules.mjs --check` | `fresh` для схемы и данных; rules 74 · jurisdictions 28 · regions 7 · `sha256:c4b921ae…f6394d1` |
| `node scripts/check-sources.mjs --dry-run` | entries 254 (unique URLs 184), registry sources 65, self-check 16/16 |
| `node scripts/run-benefits-audit.mjs --dry-run` | 20 сценариев сверены с 74 записями каталога; baseline correct 20, wrong 0; official links 20, other 0; parser self-checks 14/14; в сеть не ходил, файлов не писал |
| `npm run build` | exit 0 |
| `npm run start` (порт 3100) + curl | `/`, `/health`, `/embed`, `/audit` → 200 и `frame-ancestors 'none'`; `/widget`, `/widget/US` → 200 и `frame-ancestors *`; `/widget/ZZ` → 404; `/audit/scenarios.json` → 200 attachment; `/audit/report.json` → 404 `{"status":"pending"}`; rule pack и схема → 200 |
| скан секретов | 0 совпадений по `gsk_…`, `ghp_…`, `github_pat_…`, `AKIA…`, приватным ключам (есть только регулярные выражения в тестах и слово «начинается с gsk_» в инструкции) |
| `.env*` в git | отслеживается только `.env.example`; `.env` игнорируется |

## 6. Снапшот `/health` (базовый, из песочницы, 2026-12-20T22:51Z)

254 записи / 184 уникальных URL. Доступно 118 (ok 85, redirect 33),
bot-blocked 61, not-found 17, unreachable 58 (timeout 35, dns 11, tls 11,
refused 1), изменённых хешей 0, просроченных (>90 дней) 0.

Из 65 источников World Library: ok 28, redirect 10, bot-blocked 10, not-found 2,
unreachable 15. То есть живые статусы получены **не для всех 65**: 15 не
ответили из сети песочницы, 10 закрыты бот-защитой (нужно проверить руками),
2 отдали 404/410. Записи программ скрипт не редактирует — перепроверка вручную.

Две заглушки бот-защиты, отданные с HTTP 200, теперь помечены `bot-blocked`:
`leap.gov.gh` («One moment, please… verifying») и `www.treasury.gov.ph`
(Incapsula).

## 7. Что осталось на ваше решение

- `LICENSE`, строка 3: «Copyright (c) 2026 CivicClaim OS» — старое имя в
  юридической строке; менять имя правообладателя вслепую агент не стал.
- Старые одноразовые скрипты документов в `scripts/` (генераторы docx/xlsx,
  cover.html, en-dump.json) получили только механическую замену названия
  проекта; их тексты и старые числа в них не пересчитывались и в сайт не входят.
- `/audit` покажет числа только после реального прогона воркфлоу из пункта 2.
