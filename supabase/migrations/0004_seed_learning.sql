-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX — Learning centre seed
--
-- Real curriculum content for the SYNTRIX Learning Centre: 11 courses with
-- modules and lessons. Lesson bodies are genuine teaching content written for
-- Nigerian learners, referencing Nigerian data contexts where natural.
-- Quizzes are embedded as markdown "Knowledge check" sections.
-- Fixed UUIDs keep this seed deterministic and idempotent-safe to reason about.
-- ═══════════════════════════════════════════════════════════════════════════

insert into public.courses (id, title, slug, description, category, level, duration_hours, is_published) values
('10000000-0000-4000-8000-000000000001', 'Python for Data Science', 'python-for-data-science',
 $$Build practical Python skills for data work: types and control flow, NumPy and Pandas for tabular data, cleaning messy survey-style datasets, and a guided mini-project on a public Nigerian dataset. Assumes no prior programming experience.$$,
 'Programming', 'beginner', 20, true),
('10000000-0000-4000-8000-000000000002', 'SQL for Data Analysis', 'sql-for-data-analysis',
 $$Learn to query relational databases like a professional analyst: filtering, aggregation, joins, window functions and analytical query patterns, with exercises modelled on real reporting questions from Nigerian organisations.$$,
 'Databases', 'beginner', 14, true),
('10000000-0000-4000-8000-000000000003', 'Excel for Data Analysis', 'excel-for-data-analysis',
 $$Master spreadsheet analysis the way Nigerian teams actually use it: cleaning, formulas, pivot tables, lookup functions, charts and dashboards — plus when to graduate from Excel to code.$$,
 'Data Analysis', 'beginner', 12, true),
('10000000-0000-4000-8000-000000000004', 'Statistics for Data Science', 'statistics-for-data-science',
 $$A working command of statistics: distributions, sampling, confidence intervals, hypothesis testing, correlation and regression, taught with interpretation-first examples and honest treatment of uncertainty.$$,
 'Statistics', 'intermediate', 18, true),
('10000000-0000-4000-8000-000000000005', 'Power BI for Business Intelligence', 'power-bi-business-intelligence',
 $$Design business intelligence dashboards with Power BI: data modelling, DAX fundamentals, interactive reports and publishing practices that stand up in corporate and public-sector environments.$$,
 'Business Intelligence', 'beginner', 14, true),
('10000000-0000-4000-8000-000000000006', 'Machine Learning Foundations', 'machine-learning-foundations',
 $$From supervised learning to model evaluation: regression, classification, tree models, feature engineering and validation strategy, with a competition-style project workflow like the one used on SYNTRIX competitions.$$,
 'Machine Learning', 'intermediate', 24, true),
('10000000-0000-4000-8000-000000000007', 'Artificial Intelligence Practitioner', 'artificial-intelligence-practitioner',
 $$Modern AI systems engineering: neural networks, transformers, large language model APIs, retrieval-augmented generation, evaluation and safety, cost control and deployment patterns for African market constraints.$$,
 'Artificial Intelligence', 'advanced', 26, true),
('10000000-0000-4000-8000-000000000008', 'Data Visualisation', 'data-visualisation',
 $$Communicate evidence clearly: visual perception, chart selection, honest scales, colour, storytelling with data, and critique practice using public Nigerian statistics charts.$$,
 'Data Visualisation', 'beginner', 12, true),
('10000000-0000-4000-8000-000000000009', 'Research Methodology', 'research-methodology',
 $$Design rigorous research: questions and hypotheses, sampling, instrument design, measurement validity, ethics and consent (including Nigerian data protection obligations), analysis planning and reproducible reporting.$$,
 'Research Methods', 'intermediate', 15, true),
('10000000-0000-4000-8000-000000000010', 'SPSS for Researchers', 'spss-for-researchers',
 $$Practical IBM SPSS for academic and market research: data entry and import, variable management, descriptive statistics, t-tests, ANOVA, chi-square, reliability and export for reporting.$$,
 'Statistical Software', 'beginner', 10, true),
('10000000-0000-4000-8000-000000000011', 'R Programming', 'r-programming',
 $$R for statistical computing: data structures, the tidyverse, wrangling, visualisation with ggplot2, statistical modelling and reproducible reports with R Markdown and Quarto.$$,
 'Programming', 'intermediate', 18, true);

-- ─── Modules ───────────────────────────────────────────────────────────────

insert into public.modules (id, course_id, title, summary, position) values
-- Python
('20000000-0000-4000-8000-000000010100', '10000000-0000-4000-8000-000000000001', 'Python Essentials', 'Syntax, types, control flow, functions and working with files.', 1),
('20000000-0000-4000-8000-000000010200', '10000000-0000-4000-8000-000000000001', 'Data Wrangling with Pandas', 'DataFrames, importing CSV data, cleaning, grouping and joins.', 2),
('20000000-0000-4000-8000-000000010300', '10000000-0000-4000-8000-000000000001', 'Mini Project', 'End-to-end analysis of a public Nigerian dataset.', 3),
-- SQL
('20000000-0000-4000-8000-000000020100', '10000000-0000-4000-8000-000000000002', 'Query Fundamentals', 'SELECT, WHERE, ORDER BY, NULL handling and aggregates.', 1),
('20000000-0000-4000-8000-000000020200', '10000000-0000-4000-8000-000000000002', 'Joins and Subqueries', 'Combining tables and nested query patterns.', 2),
('20000000-0000-4000-8000-000000020300', '10000000-0000-4000-8000-000000000002', 'Analytical SQL', 'Window functions, CTEs and performance basics.', 3),
-- Excel
('20000000-0000-4000-8000-000000030100', '10000000-0000-4000-8000-000000000003', 'Spreadsheet Foundations', 'Structure, formatting, formulas and absolute references.', 1),
('20000000-0000-4000-8000-000000030200', '10000000-0000-4000-8000-000000000003', 'Analysis Toolkit', 'Cleaning, lookups, pivot tables and charts.', 2),
('20000000-0000-4000-8000-000000030300', '10000000-0000-4000-8000-000000000003', 'Dashboards and Handover', 'Dashboard design and when to move beyond Excel.', 3),
-- Statistics
('20000000-0000-4000-8000-000000040100', '10000000-0000-4000-8000-000000000004', 'Describing Data', 'Distributions, summary statistics and visual description.', 1),
('20000000-0000-4000-8000-000000040200', '10000000-0000-4000-8000-000000000004', 'Inference', 'Sampling, confidence intervals and hypothesis testing.', 2),
('20000000-0000-4000-8000-000000040300', '10000000-0000-4000-8000-000000000004', 'Relationships', 'Correlation, regression and interpretation pitfalls.', 3),
-- Power BI
('20000000-0000-4000-8000-000000050100', '10000000-0000-4000-8000-000000000005', 'Data Modelling', 'Loading data, relationships and star schemas.', 1),
('20000000-0000-4000-8000-000000050200', '10000000-0000-4000-8000-000000000005', 'DAX and Measures', 'Calculated columns, measures and time intelligence.', 2),
('20000000-0000-4000-8000-000000050300', '10000000-0000-4000-8000-000000000005', 'Reports and Publishing', 'Interactive reports, performance and sharing.', 3),
-- Machine Learning
('20000000-0000-4000-8000-000000060100', '10000000-0000-4000-8000-000000000006', 'Learning Fundamentals', 'Problem framing, train/test splits, baselines and metrics.', 1),
('20000000-0000-4000-8000-000000060200', '10000000-0000-4000-8000-000000000006', 'Core Algorithms', 'Linear models, trees, ensembles and feature engineering.', 2),
('20000000-0000-4000-8000-000000060300', '10000000-0000-4000-8000-000000000006', 'Competition Workflow', 'Validation strategy, leakage, iteration and submission hygiene.', 3),
-- AI
('20000000-0000-4000-8000-000000070100', '10000000-0000-4000-8000-000000000007', 'Neural Networks and Transformers', 'Modern model architectures and embeddings.', 1),
('20000000-0000-4000-8000-000000070200', '10000000-0000-4000-8000-000000000007', 'LLM Applications', 'Prompting, RAG, tool use and cost control.', 2),
('20000000-0000-4000-8000-000000070300', '10000000-0000-4000-8000-000000000007', 'Evaluation and Deployment', 'Offline evaluation, guardrails and serving.', 3),
-- Data Visualisation
('20000000-0000-4000-8000-000000080100', '10000000-0000-4000-8000-000000000008', 'Perception and Chart Choice', 'How people read charts and choosing the right form.', 1),
('20000000-0000-4000-8000-000000080200', '10000000-0000-4000-8000-000000000008', 'Design and Honesty', 'Colour, scales, annotation and avoiding misleading visuals.', 2),
('20000000-0000-4000-8000-000000080300', '10000000-0000-4000-8000-000000000008', 'Data Storytelling', 'Narrative structure for reports and presentations.', 3),
-- Research Methodology
('20000000-0000-4000-8000-000000090100', '10000000-0000-4000-8000-000000000009', 'Research Design', 'Questions, hypotheses, designs and measurement.', 1),
('20000000-0000-4000-8000-000000090200', '10000000-0000-4000-8000-000000000009', 'Sampling and Instruments', 'Sampling frames, questionnaires and validity.', 2),
('20000000-0000-4000-8000-000000090300', '10000000-0000-4000-8000-000000000009', 'Ethics and Reporting', 'Consent, data protection and reproducible write-ups.', 3),
-- SPSS
('20000000-0000-4000-8000-000000100100', '10000000-0000-4000-8000-000000000010', 'Getting Started with SPSS', 'Interface, data entry, imports and variable setup.', 1),
('20000000-0000-4000-8000-000000100200', '10000000-0000-4000-8000-000000000010', 'Core Analyses', 'Descriptives, t-tests, ANOVA and chi-square.', 2),
('20000000-0000-4000-8000-000000100300', '10000000-0000-4000-8000-000000000010', 'Reporting Results', 'Output management and APA-style reporting.', 3),
-- R
('20000000-0000-4000-8000-000000110100', '10000000-0000-4000-8000-000000000011', 'R Foundations', 'Vectors, data frames, functions and scripts.', 1),
('20000000-0000-4000-8000-000000110200', '10000000-0000-4000-8000-000000000011', 'Tidyverse Workflows', 'dplyr, tidyr and ggplot2 in practice.', 2),
('20000000-0000-4000-8000-000000110300', '10000000-0000-4000-8000-000000000011', 'Modelling and Reports', 'Models and reproducible reporting.', 3);

-- ─── Lessons ───────────────────────────────────────────────────────────────

insert into public.lessons (id, module_id, title, content_md, duration_minutes, position) values
('30000000-0000-4000-8000-000000010101', '20000000-0000-4000-8000-000000010100', 'Values, Types and Variables',
$$Python is a readable, general-purpose language that has become the default tool for data work. Start with values and types: numbers, strings and booleans. Variables give names to values. Learn to format strings, compare values with operators, and branch with if/elif/else.

Practice idea: write a script that takes a state name and prints a sentence about it. Small scripts like this build fluency fast.

Knowledge check: What is the output of `type(7.0)`? (float — Python treats a decimal literal as a floating-point number.)$$, 25, 1),
('30000000-0000-4000-8000-000000010102', '20000000-0000-4000-8000-000000010100', 'Control Flow, Loops and Functions',
$$Loops repeat work; functions package it. Use `for` to iterate over sequences, `while` for condition-driven repetition, and `def` to name reusable blocks of logic. Parameters and return values make functions composable.

Good habit: one function, one job, with a docstring explaining what it does. Your future self — and your teammates on a competition — will thank you.

Knowledge check: Why prefer a function over copy-pasting the same block three times? (Maintainability and correctness: one place to fix and test.)$$, 30, 2),
('30000000-0000-4000-8000-000000010201', '20000000-0000-4000-8000-000000010200', 'DataFrames and Importing Data',
$$A DataFrame is a labelled table: rows and columns, like a spreadsheet in code. Pandas loads CSV files with `pd.read_csv()`. Inspect before you analyse: `.head()`, `.shape`, `.dtypes`, `.info()`. Most real-world datasets — survey exports, administrative records, sensor logs — arrive as CSV.

Nigerian data context: many official datasets are published as CSV or Excel exports. Always read the publisher''s documentation first so you understand what each column means.

Knowledge check: What does `.shape` return? (A tuple of rows and columns.)$$, 35, 1),
('30000000-0000-4000-8000-000000010202', '20000000-0000-4000-8000-000000010200', 'Cleaning, Grouping and Merging',
$$Real data is messy: missing values, inconsistent spellings, wrong types. Clean deliberately — decide whether to drop, fill or flag each problem, and record your decisions. Then aggregate with `groupby()` and combine tables with `merge()`.

Documentation habit: keep a short cleaning log. Research integrity depends on being able to explain every transformation you made.

Knowledge check: When should you fill a missing value instead of dropping the row? (When the value is plausibly recoverable and dropping would bias or shrink your sample — document whichever you choose.)$$, 40, 2),
('30000000-0000-4000-8000-000000010301', '20000000-0000-4000-8000-000000010300', 'Planning Your Analysis',
$$Before coding, define the question. An analysis question is specific: not "look at the data" but "which states show the steepest change in X over period Y, and how confident are we?".

Write down: the question, the data you need (a SYNTRIX dataset or a catalogue entry linking to the publisher), the method, and the output. This mirrors how competitions on SYNTRIX are framed: problem statement, dataset, objective, metric.

Knowledge check: Which of these is a well-formed question: "Explore prices" or "Rank states by average price change between the two most recent periods"? (The second — it is specific and falsifiable.)$$, 25, 1),
('30000000-0000-4000-8000-000000010302', '20000000-0000-4000-8000-000000010300', 'Executing and Presenting the Mini Project',
$$Load and clean the data, run your analysis, then present: a clear headline finding, the evidence (a table or chart), and honest limitations. Publish your notebook to your SYNTRIX portfolio so others can learn from it.

Remember the platform standard: never invent numbers. If data is missing for a state or a period, say so.

Knowledge check: What belongs in the limitations section? (Data gaps, sampling constraints, assumptions made during cleaning, and what the analysis cannot conclude.)$$, 45, 2),

('30000000-0000-4000-8000-000000020101', '20000000-0000-4000-8000-000000020100', 'SELECT, WHERE and ORDER BY',
$$SQL retrieves data from relational databases. The core pattern is `SELECT columns FROM table WHERE condition ORDER BY column`. Filters combine with AND/OR, and `LIKE` matches patterns. Always limit exploratory queries — `LIMIT 100` protects you from accidental million-row downloads on a slow connection.

Nigerian context: SQL is the highest-demand data skill in Nigerian analyst job listings. Master the basics before the clever stuff.

Knowledge check: What does `WHERE state = 'Lagos'` do? (Returns only rows where the state column is exactly "Lagos".)$$, 30, 1),
('30000000-0000-4000-8000-000000020102', '20000000-0000-4000-8000-000000020100', 'Aggregates, GROUP BY and NULLs',
$$Aggregate functions summarise: COUNT, SUM, AVG, MIN, MAX. `GROUP BY` applies them per category. NULL means "unknown" — it is not zero, and it silently changes averages and counts. Handle it deliberately with `COALESCE`, `IS NULL` or explicit filtering.

Knowledge check: Why can `AVG(column)` mislead when many values are NULL? (NULLs are excluded from the average, so it may be computed over fewer rows than you expect — state the denominator.)$$, 35, 2),
('30000000-0000-4000-8000-000000020201', '20000000-0000-4000-8000-000000020200', 'Joins in Practice',
$$Joins combine tables on a key. INNER JOIN keeps matches; LEFT JOIN keeps every left row even without a match. Choose deliberately — an inner join can silently drop records, which matters when each row is a person, a school or a health facility.

Knowledge check: You join 37 state rows to a table with data for 30 states using INNER JOIN. How many rows remain? (30 — the seven unmatched states are dropped. Use LEFT JOIN if you need all 37.)$$, 35, 1),
('30000000-0000-4000-8000-000000020202', '20000000-0000-4000-8000-000000020200', 'Subqueries and CTEs',
$$A subquery is a query inside another; a CTE (`WITH ... AS`) names a query for readability. Prefer CTEs for multi-step logic — they read top-to-bottom and are easier to debug and review.

Knowledge check: What is the main readability advantage of a CTE over a deeply nested subquery? (Named, sequential steps that a reviewer can follow and test one at a time.)$$, 30, 2),
('30000000-0000-4000-8000-000000020301', '20000000-0000-4000-8000-000000020300', 'Window Functions',
$$Window functions compute across rows without collapsing them: `ROW_NUMBER()`, `RANK()`, `LAG()` and running totals with `OVER (PARTITION BY ... ORDER BY ...)`. They answer "top N per group" and period-over-period questions that otherwise need painful self-joins.

Knowledge check: What is the difference between RANK and ROW_NUMBER on ties? (RANK gives tied rows the same value and skips subsequent ranks; ROW_NUMBER always assigns unique sequential numbers.)$$, 40, 1),
('30000000-0000-4000-8000-000000020302', '20000000-0000-4000-8000-000000020300', 'Performance and Query Habits',
$$Index columns you filter and join on, select only the columns you need, and read the query plan when something is slow. On shared infrastructure — common in Nigerian institutions — courteous queries keep everyone productive.

Knowledge check: Name two habits that reduce query cost. (Select only needed columns; filter early; use indexes on join/filter keys — any two.)$$, 30, 2),

('30000000-0000-4000-8000-000000030101', '20000000-0000-4000-8000-000000030100', 'Structure, Formulas and References',
$$Organise workbooks so others can use them: one data table per sheet, headers in row one, no merged cells in data ranges. Formulas like SUM, IF and absolute references ($A$1) are the foundation of everything else.

Knowledge check: When do you need `$` in a cell reference? (When a reference must stay fixed as the formula is copied — e.g. a tax rate or lookup table.)$$, 30, 1),
('30000000-0000-4000-8000-000000030102', '20000000-0000-4000-8000-000000030100', 'Data Cleaning in Excel',
$$Typing errors, extra spaces and text-that-looks-like-numbers break analysis. Use TRIM, Find & Replace, Text-to-Columns, Remove Duplicates and validation lists. Convert types explicitly. Clean on a copy — never overwrite raw data.

Knowledge check: Why keep a raw untouched sheet? (Reproducibility: you can always redo the cleaning steps and verify the result.)$$, 35, 2),
('30000000-0000-4000-8000-000000030201', '20000000-0000-4000-8000-000000030200', 'Lookups and Pivot Tables',
$$XLOOKUP/VLOOKUP combine tables; pivot tables summarise large data in seconds: rows, columns, values and filters. A well-built pivot answers "how much, where, when" faster than almost anything else.

Knowledge check: What are the four areas of a pivot table? (Rows, Columns, Values, Filters.)$$, 40, 1),
('30000000-0000-4000-8000-000000030202', '20000000-0000-4000-8000-000000030200', 'Charts That Tell the Truth',
$$Choose charts that match the comparison: bar for categories, line for trends, avoid pie charts for more than a few slices. Label units clearly — a chart about Nigerian states should say whether values are totals, per capita or percentages.

Knowledge check: You chart total values for 37 states with very different populations. What must the reader know? (Whether the values are totals or per-capita — the ranking can reverse depending on the measure.)$$, 35, 2),
('30000000-0000-4000-8000-000000030301', '20000000-0000-4000-8000-000000030300', 'Building a Dashboard',
$$A dashboard is a decision tool: pick the 5–7 numbers a manager actually needs, place the most important first, and keep filters obvious. Test with real users: if they ask what a number means, the label is wrong.

Knowledge check: What is the first step in dashboard design? (Understanding the decision the dashboard supports — not choosing chart types.)$$, 40, 1),
('30000000-0000-4000-8000-000000030302', '20000000-0000-4000-8000-000000030300', 'When to Leave Excel',
$$Excel is powerful until it is not: when data exceeds a few hundred thousand rows, refreshes must be automated, logic needs testing, or models need validation, move to SQL, Python or R. Knowing when to switch is a professional skill.

Knowledge check: Name two signals it is time to move beyond Excel. (Data size beyond comfortable limits; need for automated/reproducible pipelines; need for statistical validation — any two.)$$, 25, 2),

('30000000-0000-4000-8000-000000040101', '20000000-0000-4000-8000-000000040100', 'Distributions and Summary Statistics',
$$Mean, median and spread (variance, standard deviation, IQR) describe data. Plot distributions before summarising: a mean alone can hide skewness and outliers. Histograms and box plots reveal what a table of numbers cannot.

Knowledge check: Income-like data is usually right-skewed. Which summary is more representative — mean or median? (The median — the mean is pulled up by a few very large values.)$$, 35, 1),
('30000000-0000-4000-8000-000000040102', '20000000-0000-4000-8000-000000040100', 'Probability Essentials',
$$Probability underpins inference: events, conditional probability, independence and common distributions (binomial, normal). Understanding expected value and variance prepares you for sampling next.

Knowledge check: What does "independent events" mean? (Knowing one occurred does not change the probability of the other.)$$, 35, 2),
('30000000-0000-4000-8000-000000040201', '20000000-0000-4000-8000-000000040200', 'Sampling and Confidence Intervals',
$$Samples estimate populations; the estimate carries uncertainty. A 95% confidence interval means that if we repeated the study many times, about 95% of such intervals would contain the true value — not that there is a 95% chance the true value lies in this particular interval.

Nigerian context: household surveys like the NDHS and MICS publish sampling errors — always report intervals, never bare point estimates.

Knowledge check: Your survey estimates 40% ± 3% for a state. What is the honest statement? (The data is consistent with values from 37% to 43% at the stated confidence level.)$$, 45, 1),
('30000000-0000-4000-8000-000000040202', '20000000-0000-4000-8000-000000040200', 'Hypothesis Testing without Self-Deception',
$$Tests quantify evidence against a null hypothesis: p-values, significance levels, Type I and Type II errors. Pre-register your hypotheses where possible, correct for multiple comparisons, and never confuse "not significant" with "no effect".

Knowledge check: A p-value of 0.03 means what? (Assuming the null hypothesis is true, data this extreme or more would occur 3% of the time — it is not the probability the hypothesis is true.)$$, 45, 2),
('30000000-0000-4000-8000-000000040301', '20000000-0000-4000-8000-000000040300', 'Correlation and Its Limits',
$$Correlation measures linear association between -1 and 1. It says nothing about causation, and it is sensitive to outliers. Scatter plots first, correlation second.

Knowledge check: Ice cream sales and drowning incidents correlate strongly. What is the honest interpretation? (A lurking variable — hot weather — drives both; correlation does not establish causation.)$$, 35, 1),
('30000000-0000-4000-8000-000000040302', '20000000-0000-4000-8000-000000040300', 'Regression and Interpretation',
$$Linear regression models an outcome from predictors: coefficients, R², residuals and assumptions (linearity, independence, constant variance, normality of errors). Check assumptions with residual plots; report effect sizes with intervals.

Knowledge check: What does a coefficient of 2.5 on "years of experience" mean in a salary model? (Holding other predictors fixed, each additional year is associated with an average increase of 2.5 units of salary — an association, not a guaranteed causal effect.)$$, 45, 2),

('30000000-0000-4000-8000-000000050101', '20000000-0000-4000-8000-000000050100', 'Loading Data and Star Schemas',
$$Power BI reports sit on a data model. Load clean tables and shape them into a star schema: a fact table (events or measures) surrounded by dimension tables (states, dates, products). Simple models are faster and easier to maintain.

Knowledge check: What distinguishes a fact table from a dimension table? (Facts hold measurable events and numbers; dimensions hold descriptive attributes you filter and group by.)$$, 35, 1),
('30000000-0000-4000-8000-000000050102', '20000000-0000-4000-8000-000000050100', 'Relationships and the Date Table',
$$Relationships propagate filters. Use a dedicated date table for time intelligence — never rely on an auto date hierarchy for serious reporting. Mark it as a date table and relate it to your fact table.

Knowledge check: Why a separate date table? (It gives consistent period logic — fiscal years, quarters, working days — across every measure in the model.)$$, 30, 2),
('30000000-0000-4000-8000-000000050201', '20000000-0000-4000-8000-000000050200', 'DAX Fundamentals',
$$DAX is formula language for models. Measures compute at query time and respond to filter context. Start with SUM, DIVIDE (never raw division), CALCULATE and basic time intelligence like SAMEPERIODLASTYEAR.

Knowledge check: Why prefer DIVIDE(a, b) over a/b? (DIVIDE handles division by zero gracefully, returning a blank or your chosen alternative.)$$, 40, 1),
('30000000-0000-4000-8000-000000050202', '20000000-0000-4000-8000-000000050200', 'Measures That Answer Questions',
$$Name measures after business questions: "Revenue year-to-date", "Completion rate". Keep them testable — a measure you can validate against a known number is trustworthy.

Knowledge check: A stakeholder says a total "looks wrong". What is your first move? (Reconcile against a trusted source for a simple slice — one state, one month — and trace where the model diverges.)$$, 35, 2),
('30000000-0000-4000-8000-000000050301', '20000000-0000-4000-8000-000000050300', 'Interactive Reports',
$$Design for exploration: consistent filters, drill-through for detail, tooltips for context, and a clear visual hierarchy. Mobile layout matters — many Nigerian stakeholders review dashboards on phones.

Knowledge check: What should the top-left of a report contain? (The single most important number or message for the report''s decision.)$$, 35, 1),
('30000000-0000-4000-8000-000000050302', '20000000-0000-4000-8000-000000050300', 'Publishing and Governance',
$$Publish through a workspace with row-level security where audiences differ, scheduled refreshes for live data, and documented ownership. Governance is what makes a dashboard survive staff turnover.

Knowledge check: What problem does row-level security solve? (Different users see only the data they are authorised to see — e.g. a state officer sees only their state.)$$, 30, 2),

('30000000-0000-4000-8000-000000060101', '20000000-0000-4000-8000-000000060100', 'Problem Framing and Baselines',
$$Machine learning starts with framing: is this regression, classification, ranking or clustering? Define the target, the unit of prediction and the metric. Then build the simplest baseline first — a naive model sets the bar every complex model must beat.

Nigerian context: SYNTRIX competitions state the metric explicitly (e.g. RMSE for food price prediction). Read it carefully — it defines "better".

Knowledge check: Why start with a baseline? (It quantifies whether complexity actually helps and catches pipeline bugs early.)$$, 40, 1),
('30000000-0000-4000-8000-000000060102', '20000000-0000-4000-8000-000000060100', 'Train, Validate, Test',
$$Split data honestly: train to fit, validation to choose, test to estimate. Time-based data needs time-based splits — random splits leak the future. Cross-validation stabilises estimates on small datasets.

Knowledge check: Why is a random split wrong for forecasting next quarter''s prices? (It lets the model train on future data relative to its test rows — leaking information it would not have in production.)$$, 45, 2),
('30000000-0000-4000-8000-000000060201', '20000000-0000-4000-8000-000000060200', 'Linear Models and Trees',
$$Linear/logistic regression is interpretable and strong on tabular data. Decision trees capture non-linearity; random forests and gradient boosting usually win on structured data. Understand bias–variance trade-offs before stacking complexity.

Knowledge check: Which model family is usually the strongest starting point on medium-size tabular data? (Gradient-boosted decision trees — after a simple baseline.)$$, 45, 1),
('30000000-0000-4000-8000-000000060202', '20000000-0000-4000-8000-000000060200', 'Feature Engineering',
$$Features carry domain knowledge: date parts, lags, aggregations per group, text counts. Good features beat exotic models. Watch for leakage — anything computed using information unavailable at prediction time.

Knowledge check: Give one legitimate lag feature and one leaky feature for monthly price forecasting. (Legit: last month''s price. Leaky: the annual average that includes the month being predicted.)$$, 45, 2),
('30000000-0000-4000-8000-000000060301', '20000000-0000-4000-8000-000000060300', 'Validation Strategy and Leakage',
$$Your validation setup is the model of your model''s future. Mirror deployment conditions: same time windows, same geography splits. Audit features for leakage and keep a reproducible pipeline from raw data to submission.

Knowledge check: You join a table of "final annual totals" to monthly rows. What is the risk? (The final total includes months after the one being predicted — classic temporal leakage.)$$, 40, 1),
('30000000-0000-4000-8000-000000060302', '20000000-0000-4000-8000-000000060300', 'Iteration and Submission Hygiene',
$$Track experiments: hypothesis, change, score. Diminishing returns are real — know when to stop. For submissions, validate row counts, IDs and formats before submitting; a malformed file scores nothing no matter how good the model is.

Knowledge check: Your submission file has the right predictions but wrong row order. What happens on an ID-based metric? (If IDs are matched correctly, order does not matter; if the evaluator relies on row order, scores will be wrong — check the competition''s stated format.)$$, 35, 2),

('30000000-0000-4000-8000-000000070101', '20000000-0000-4000-8000-000000070100', 'Neural Networks in Practice',
$$Neural networks learn layered representations: dense layers, activation functions, optimisation via gradient descent, and regularisation. On tabular data they rarely beat boosted trees — know when depth learning is justified (vision, speech, language).

Knowledge check: Name a problem class where deep learning is clearly justified. (Image recognition, speech or natural language understanding — anything with unstructured, high-dimensional inputs.)$$, 45, 1),
('30000000-0000-4000-8000-000000070102', '20000000-0000-4000-8000-000000070100', 'Transformers and Embeddings',
$$Transformers power modern language and vision models. Embeddings map text or images into vector space where similarity becomes distance — the basis of search, clustering and recommendation systems.

Knowledge check: What does an embedding let you compute? (Semantic similarity between items — e.g. how close two questions or two documents are in meaning.)$$, 45, 2),
('30000000-0000-4000-8000-000000070201', '20000000-0000-4000-8000-000000070200', 'LLM APIs, Prompting and RAG',
$$Large language models are services you call with prompts. Retrieval-augmented generation grounds answers in your documents: embed, retrieve, then generate with citations. This is how the SYNTRIX AI assistant architecture works.

Knowledge check: Why does RAG reduce hallucination? (The model answers from retrieved source text it can cite, instead of relying purely on memory.)$$, 50, 1),
('30000000-0000-4000-8000-000000070202', '20000000-0000-4000-8000-000000070200', 'Cost, Latency and Reliability',
$$API calls cost money and time — both scarce on Nigerian projects. Cache responses, choose smaller models for routine tasks, set token budgets and handle failures gracefully. Design for unreliable networks: retries, timeouts and idempotency.

Knowledge check: Name two cost-control techniques for an LLM-powered product. (Model routing by task difficulty; caching frequent queries; tight token budgets — any two.)$$, 40, 2),
('30000000-0000-4000-8000-000000070301', '20000000-0000-4000-8000-000000070300', 'Evaluating AI Systems',
$$Bleeding-edge demos flatter; evaluation tells the truth. Build test sets from real cases, score with automatic metrics plus human review, and track regressions across model versions. Safety evaluation — bias, harmful output, privacy — belongs in the same loop.

Knowledge check: Why is a benchmark of 50 real cases more useful than vibes? (It gives a repeatable measure you can compare across changes, and it exposes failure modes.)$$, 45, 1),
('30000000-0000-4000-8000-000000070302', '20000000-0000-4000-8000-000000070300', 'Deployment Patterns',
$$Ship AI behind APIs with versioning, monitoring and guardrails: input validation, output filters, rate limits and audit logs. The Python execution infrastructure on SYNTRIX follows this pattern — untrusted code runs in isolation, never on the web server.

Knowledge check: Why must user-submitted code never run in the web process? (It would compromise the whole platform; sandboxed, resource-limited execution contains failures.)$$, 45, 2),

('30000000-0000-4000-8000-000000080101', '20000000-0000-4000-8000-000000080100', 'How People Read Charts',
$$Perception has ranked accuracy: we compare lengths and positions well, areas and angles worse. Choose chart forms accordingly: bar charts over pie charts for precise comparison, position over area for magnitude.

Knowledge check: Why are bar charts preferred to pie charts for comparing six categories? (Length comparisons are more precise than angle comparisons.)$$, 30, 1),
('30000000-0000-4000-8000-000000080102', '20000000-0000-4000-8000-000000080100', 'Choosing the Right Chart',
$$Match the chart to the question: trend over time (line), comparison across categories (bar), distribution (histogram), relationship (scatter), composition (stacked bar). Write the question first; the chart follows.

Knowledge check: Which chart shows the distribution of household expenditure? (A histogram — or a box plot for comparing distributions across groups.)$$, 30, 2),
('30000000-0000-4000-8000-000000080201', '20000000-0000-4000-8000-000000080200', 'Colour, Scales and Annotation',
$$Colour encodes meaning: sequential for magnitude, diverging for deviation, categorical for groups. Keep axes at zero for bar charts, label units, and annotate the point where something changed. Colour-blind-safe palettes are non-negotiable.

Knowledge check: Why must bar chart axes start at zero? (Bar length encodes value; a truncated axis exaggerates differences.)$$, 35, 1),
('30000000-0000-4000-8000-000000080202', '20000000-0000-4000-8000-000000080200', 'Avoiding Misleading Visuals',
$$Dual axes, truncated axes, cherry-picked ranges and 3D distortion mislead. The fix is discipline: state the source, the period and the units, and give your chart to someone else to critique before publishing.

Knowledge check: A chart shows explosive growth using an axis starting at 90. What is wrong? (Truncated axis exaggerates the change; either start at zero or make the truncation explicit.)$$, 35, 2),
('30000000-0000-4000-8000-000000080301', '20000000-0000-4000-8000-000000080300', 'Storytelling with Data',
$$Structure: context and question, evidence, insight, action. Every slide earns its place. Use the "say-then-show" pattern — state the finding in words, then prove it visually.

Knowledge check: What is the one-sentence test for a chart? (Can the audience state the finding after seeing it for five seconds? If not, simplify or annotate.)$$, 35, 1),
('30000000-0000-4000-8000-000000080302', '20000000-0000-4000-8000-000000080300', 'Building a Data Narrative Case Study',
$$Assemble a full narrative from public Nigerian statistics: define the question, assemble sourced evidence, choose honest visuals, write limitations, and present to a mixed audience. Publish the result to your SYNTRIX portfolio.

Knowledge check: What must always accompany published data visuals? (Source attribution and the period covered — the same standard SYNTRIX enforces on datasets.)$$, 45, 2),

('30000000-0000-4000-8000-000000090101', '20000000-0000-4000-8000-000000090100', 'From Interest to Research Question',
$$Good research questions are specific, answerable and meaningful. Convert broad interests into questions with a defined population, variables and timeframe. Then state hypotheses in falsifiable form.

Knowledge check: Turn this into a research question: "education in northern Nigeria". (Example: "What is the relationship between school proximity and completion rates in three LGAs of Kaduna State between 2018 and 2023?")$$, 35, 1),
('30000000-0000-4000-8000-000000090102', '20000000-0000-4000-8000-000000090100', 'Research Designs and Measurement',
$$Experiments, surveys, case studies and observational analyses answer different questions. Operationalise variables carefully — measurement validity decides whether your conclusions hold. Document every construct and its indicator.

Knowledge check: When is a randomised experiment impossible or unethical? (When the intervention cannot be withheld or randomised — e.g. policy changes or harmful exposures — use quasi-experimental designs and state the limits.)$$, 40, 2),
('30000000-0000-4000-8000-000000090201', '20000000-0000-4000-8000-000000090200', 'Sampling Frames and Field Realities',
$$A sample is only as good as its frame. Nigerian fieldwork spans urban and rural settings with hard-to-reach populations: plan for non-response, design weights and logistics. Pilot everything.

Knowledge check: Why does a phone-only survey risk bias in Nigeria? (Phone access correlates with income, location and age — the sample under-represents people without reliable phone access.)$$, 45, 1),
('30000000-0000-4000-8000-000000090202', '20000000-0000-4000-8000-000000090200', 'Questionnaire Design and Validity',
$$Questions must be clear, neutral and answerable. Use validated scales where they exist, test translation quality, and measure reliability (e.g. Cronbach''s alpha) for multi-item constructs.

Knowledge check: Rewrite this leading question: "Don''t you agree prices are rising too fast?" (Neutral: "How would you describe the change in prices over the past year?" with ordered response options.)$$, 40, 2),
('30000000-0000-4000-8000-000000090301', '20000000-0000-4000-8000-000000090300', 'Ethics, Consent and Data Protection',
$$Research involving people requires informed consent, minimal collection and secure handling. In Nigeria, the Nigeria Data Protection Act 2023 governs personal data processing — know the lawful basis for your work, anonymise where possible, and never republish identifying records.

Knowledge check: A dataset contains names and phone numbers "for follow-up". What must you do before analysis? (Secure and restrict identifiers, obtain appropriate consent, and analyse on de-identified data.)$$, 45, 1),
('30000000-0000-4000-8000-000000090302', '20000000-0000-4000-8000-000000090300', 'Reproducible Reporting',
$$Report methods so others can reproduce: data sources with versions, cleaning steps, code, and results with uncertainty. Reproducibility is trust. Share analysis code on your SYNTRIX portfolio where licensing permits.

Knowledge check: What three things must a reproducible methods section state? (Data sources and vintage, all transformation steps, and analysis code or exact statistical procedures.)$$, 40, 2),

('30000000-0000-4000-8000-000000100101', '20000000-0000-4000-8000-000000100100', 'The SPSS Environment',
$$SPSS has two views: Data View (the grid) and Variable View (metadata). Define variables properly — type, labels, measurement level and missing values — before entering data. Good metadata prevents analysis errors later.

Knowledge check: What is the purpose of variable labels? (They carry the human-readable question or meaning, so output tables are interpretable months later.)$$, 30, 1),
('30000000-0000-4000-8000-000000100102', '20000000-0000-4000-8000-000000100100', 'Importing and Managing Data',
$$Import Excel/CSV via File > Import, verify row counts and value labels, and use Transform tools for recoding and computed variables. Keep syntax: point-and-click disappears from your methods section; syntax does not.

Knowledge check: Why save SPSS syntax instead of only menus? (Syntax documents exactly what you did, enabling review and reproducibility.)$$, 30, 2),
('30000000-0000-4000-8000-000000100201', '20000000-0000-4000-8000-000000100200', 'Descriptives, t-tests and ANOVA',
$$Frequencies and descriptives first, then compare groups: independent t-tests for two groups, ANOVA for more, with assumptions checked (normality, homogeneity of variance) and post-hoc tests where needed.

Knowledge check: Which test compares average scores across three teaching methods? (One-way ANOVA — followed by post-hoc comparisons if significant.)$$, 45, 1),
('30000000-0000-4000-8000-000000100202', '20000000-0000-4000-8000-000000100200', 'Chi-square and Non-parametrics',
$$Chi-square tests associations between categorical variables. When assumptions fail or data is ordinal, use non-parametric alternatives (Mann-Whitney, Kruskal-Wallis). Report effect sizes alongside p-values.

Knowledge check: What does a chi-square test require about expected cell counts? (Sufficient expected counts in each cell — typically at least 5 — or categories must be combined.)$$, 40, 2),
('30000000-0000-4000-8000-000000100301', '20000000-0000-4000-8000-000000100300', 'Reading SPSS Output',
$$SPSS output tables are verbose: identify the statistic, the significance column and the effect size. Learn the common tables (Group Statistics, Independent Samples Test, ANOVA) until reading them is instant.

Knowledge check: In the Independent Samples Test table, which column decides significance? (Sig. (2-tailed) — the p-value, compared against your chosen alpha level.)$$, 35, 1),
('30000000-0000-4000-8000-000000100302', '20000000-0000-4000-8000-000000100300', 'Exporting and APA Reporting',
$$Export tables to Word/Excel, clean them to APA style, and report: test used, assumptions, statistic value, degrees of freedom, p-value, effect size and interpretation in plain language.

Knowledge check: Write the reporting sentence skeleton for a t-test. ("An independent-samples t-test showed [no] significant difference, t(df) = x.xx, p = .xx, d = x.xx, between [group A] and [group B].")$$, 35, 2),

('30000000-0000-4000-8000-000000110101', '20000000-0000-4000-8000-000000110100', 'Vectors, Data Frames and Functions',
$$R''s core structures: vectors, factors, lists and data frames. Functions are first-class; `<-` assigns; indexing uses `[]` and `$`. R is built for statistics — the basics map directly onto statistical thinking.

Knowledge check: What does `df$state` extract? (The "state" column of the data frame df as a vector.)$$, 35, 1),
('30000000-0000-4000-8000-000000110102', '20000000-0000-4000-8000-000000110100', 'Scripts, Projects and Packages',
$$Work in RStudio projects, write scripts not console history, and manage packages deliberately. `install.packages()` once, `library()` every session. Comment your code as if a reviewer will read it — they will.

Knowledge check: Why use an RStudio project (.Rproj)? (It fixes the working directory and makes paths portable across machines.)$$, 30, 2),
('30000000-0000-4000-8000-000000110201', '20000000-0000-4000-8000-000000110200', 'Wrangling with dplyr and tidyr',
$$The grammar of data manipulation: filter, select, mutate, summarise, group_by, arrange, and reshaping with pivot_longer/pivot_wider. Pipes (`|>`) chain steps into readable pipelines.

Knowledge check: What does `group_by(state) |> summarise(m = mean(x, na.rm = TRUE))` return? (One row per state with that state''s mean of x, ignoring missing values.)$$, 45, 1),
('30000000-0000-4000-8000-000000110202', '20000000-0000-4000-8000-000000110200', 'Visualisation with ggplot2',
$$ggplot2 builds charts layer by layer: data, aesthetics, geoms, then themes and labels. Its consistency makes complex visuals — facets, dual summaries, annotations — achievable with small code changes.

Knowledge check: What do `aes()` and `geom_point()` each specify? (aes maps data columns to visual properties; geom_point draws the marks as points.)$$, 45, 2),
('30000000-0000-4000-8000-000000110301', '20000000-0000-4000-8000-000000110300', 'Statistical Modelling in R',
$$R''s modelling functions share a formula interface: `lm()`, `glm()`, `t.test()`, `aov()`. Extract tidy results with broom, check diagnostics with plot(), and interpret coefficients with intervals.

Knowledge check: What does `lm(y ~ x1 + x2, data = df)` fit? (A linear model predicting y from x1 and x2 with an intercept.)$$, 45, 1),
('30000000-0000-4000-8000-000000110302', '20000000-0000-4000-8000-000000110300', 'Reproducible Reports with Quarto',
$$Quarto/R Markdown weave code, results and narrative into one document that regenerates when data changes. Parameterised reports turn one analysis into many — e.g. one report per state. This is professional practice, not a luxury.

Knowledge check: Why is a parameterised report superior to 37 copies of an R script? (One source of truth: fixing a bug fixes every state''s output automatically.)$$, 40, 2);
