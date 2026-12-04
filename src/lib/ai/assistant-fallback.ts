import type { ChatMessage } from "./openrouter";

export type PlatformContextSummary = {
  datasets?: { title: string; slug: string; source_name: string; category: string }[];
  competitions?: { title: string; slug: string; evaluation_metric: string }[];
  courses?: { title: string; slug: string; level: string }[];
  datasetSchema?: string | null;
};

/**
 * Built-in SYNTRIX Knowledge & Data Science Assistant responder.
 *
 * Ensures members always receive accurate, actionable guidance on data cleaning,
 * Python, SQL, statistics, machine learning, research methodology and SYNTRIX
 * workflows even when an external model gateway is not active.
 */
export function generateSyntrixAssistantReply(
  messages: ChatMessage[],
  context: PlatformContextSummary = {}
): string {
  const lastUser =
    [...messages].reverse().find((m) => m.role === "user")?.content.trim() ?? "";
  const q = lastUser.toLowerCase();

  // 1. Missing values / survey cleaning
  if (
    q.includes("missing") ||
    q.includes("null") ||
    q.includes("nan") ||
    q.includes("imput") ||
    q.includes("clean")
  ) {
    return [
      "### Handling Missing Values in Survey & Tabular Datasets",
      "",
      "Before imputing, diagnose **why** values are missing, especially in household or institutional surveys (such as NBS General Household Survey or market price panels):",
      "",
      "1. **Audit missingness by column and group** — check whether missingness clusters in specific states, LGAs or survey waves (MAR/MNAR) rather than occurring completely at random (MCAR).",
      "2. **Preserve skip-logic blanks** — in questionnaires, an unanswered follow-up often means *not applicable*, not missing. Encode it explicitly (for example `\"not_applicable\"`) rather than imputing.",
      "3. **Impute within homogeneous strata** — for continuous skewed variables (income, expenditure, crop yield), group-median imputation by `state` or `urban_rural` avoids distortion from outliers.",
      "4. **Add missingness indicators** — for tree models (LightGBM, XGBoost, Random Forest), keep a binary `_is_missing` flag when missingness itself carries signal.",
      "",
      "```python",
      "import pandas as pd",
      "",
      "df = pd.read_csv('household_survey.csv')",
      "",
      "# 1. Inspect missingness share (%)",
      "missing_pct = (df.isna().mean() * 100).round(2).sort_values(ascending=False)",
      "print(missing_pct[missing_pct > 0])",
      "",
      "# 2. Flag missingness before group-median imputation",
      "df['expenditure_missing'] = df['monthly_expenditure_ngn'].isna().astype(int)",
      "df['monthly_expenditure_ngn'] = df.groupby('state')['monthly_expenditure_ngn'].transform(",
      "    lambda s: s.fillna(s.median())",
      ")",
      "",
      "# 3. Categorical columns: explicit 'Unknown' category",
      "df['roof_material'] = df['roof_material'].fillna('Unknown')",
      "```",
      "",
      "> **Tip:** You can also upload your CSV directly in the [SYNTRIX AI Lab](/ai-lab) or [Playground](/playground) to inspect column-by-column missingness percentages automatically.",
    ].join("\n");
  }

  // 2. Metrics: RMSE vs MAE / classification / evaluation
  if (
    q.includes("rmse") ||
    q.includes("mae") ||
    q.includes("mape") ||
    q.includes("f1") ||
    q.includes("auc") ||
    q.includes("metric") ||
    q.includes("loss")
  ) {
    return [
      "### Choosing & Optimising Evaluation Metrics (RMSE vs MAE)",
      "",
      "Both **RMSE** (Root Mean Squared Error) and **MAE** (Mean Absolute Error) measure prediction error in the target's original units (for example, Naira `NGN` in a food-price forecast):",
      "",
      "- **RMSE** squares residuals before averaging: $\\text{RMSE} = \\sqrt{\\frac{1}{n}\\sum (y_i - \\hat{y}_i)^2}$. Large errors are penalised disproportionately, and the optimal point prediction targets the **conditional mean**.",
      "- **MAE** averages absolute residuals: $\\text{MAE} = \\frac{1}{n}\\sum |y_i - \\hat{y}_i|$. Every Naira of error weighs equally, making it robust to seasonal spikes or market shocks, and the optimal prediction targets the **conditional median**.",
      "",
      "**Practical competition rules:**",
      "1. **Match your training objective to the leaderboard metric** — train with `objective='regression'` (L2) when scored on RMSE, and `objective='regression_l1'` when scored on MAE.",
      "2. **Inspect extreme target spikes** — under RMSE, a handful of unmodelled seasonal price shocks in border or metropolitan markets can dominate your score.",
      "3. **Validate with time-aware splits** — for price or macro series, validate on future months (`TimeSeriesSplit`) rather than random k-fold to prevent data leakage.",
      "",
      "```python",
      "import numpy as np",
      "from sklearn.metrics import mean_absolute_error, root_mean_squared_error",
      "",
      "rmse = root_mean_squared_error(y_true, y_pred)",
      "mae = mean_absolute_error(y_true, y_pred)",
      "print(f'RMSE: {rmse:,.2f} | MAE: {mae:,.2f}')",
      "```",
    ].join("\n");
  }

  // 3. Merging / joining CSVs or Python / Pandas questions
  if (
    q.includes("merge") ||
    q.includes("pandas") ||
    q.includes("csv") ||
    q.includes("python") ||
    q.includes("dataframe")
  ) {
    return [
      "### Merging & Standardising Datasets in Python (`pandas`)",
      "",
      "When combining Nigerian datasets on keys like `state` and `year`, standardise key spelling first (for example `\"FCT\"` vs `\"Federal Capital Territory\"` or trailing spaces) and validate key uniqueness before joining:",
      "",
      "```python",
      "import pandas as pd",
      "",
      "macro = pd.read_csv('state_gdp.csv')",
      "prices = pd.read_csv('food_prices.csv')",
      "",
      "STATE_ALIASES = {",
      "    'abuja': 'FCT',",
      "    'federal capital territory': 'FCT',",
      "    'fct abuja': 'FCT',",
      "    'nasarawa': 'Nasarawa',",
      "}",
      "",
      "def clean_keys(df: pd.DataFrame) -> pd.DataFrame:",
      "    out = df.copy()",
      "    s = out['state'].astype(str).str.strip()",
      "    out['state'] = s.str.lower().map(STATE_ALIASES).fillna(s.str.title())",
      "    out['year'] = pd.to_numeric(out['year'], errors='coerce').astype('Int64')",
      "    return out",
      "",
      "macro_clean = clean_keys(macro)",
      "prices_clean = clean_keys(prices)",
      "",
      "# Check unmatched states before merging",
      "unmatched = set(prices_clean['state']) - set(macro_clean['state'])",
      "if unmatched:",
      "    print('Unmatched states:', sorted(unmatched))",
      "",
      "merged = pd.merge(",
      "    prices_clean,",
      "    macro_clean,",
      "    on=['state', 'year'],",
      "    how='left',",
      "    validate='many_to_one',",
      ")",
      "print(merged.shape)",
      "```",
      "",
      "- Use `validate='one_to_one'` or `'many_to_one'` so accidental duplicate keys raise an immediate error instead of silently multiplying rows.",
    ].join("\n");
  }

  // 4. SQL queries
  if (
    q.includes("sql") ||
    q.includes("select ") ||
    q.includes("group by") ||
    q.includes("join") ||
    q.includes("window function")
  ) {
    return [
      "### Writing Clean Analytical SQL Queries",
      "",
      "Use Common Table Expressions (`WITH`) to keep aggregations, missing-value handling and window calculations readable and auditable:",
      "",
      "```sql",
      "WITH state_monthly AS (",
      "  SELECT",
      "    state,",
      "    DATE_TRUNC('month', recorded_date) AS month,",
      "    AVG(price_ngn) AS avg_price_ngn,",
      "    COUNT(*) AS observations",
      "  FROM food_prices",
      "  WHERE price_ngn IS NOT NULL",
      "  GROUP BY state, DATE_TRUNC('month', recorded_date)",
      ")",
      "SELECT",
      "  state,",
      "  month,",
      "  ROUND(avg_price_ngn, 2) AS avg_price_ngn,",
      "  ROUND(",
      "    100.0 * (avg_price_ngn - LAG(avg_price_ngn) OVER (PARTITION BY state ORDER BY month))",
      "    / NULLIF(LAG(avg_price_ngn) OVER (PARTITION BY state ORDER BY month), 0),",
      "    2",
      "  ) AS mom_change_pct",
      "FROM state_monthly",
      "ORDER BY state, month DESC;",
      "```",
      "",
      "- Always guard denominators with `NULLIF(..., 0)` to avoid division-by-zero failures.",
      "- Filter `IS NOT NULL` explicitly when comparing counts across columns.",
    ].join("\n");
  }

  // 5. Sampling / survey / research design
  if (
    q.includes("sampl") ||
    q.includes("survey") ||
    q.includes("research") ||
    q.includes("methodology") ||
    q.includes("states") ||
    q.includes("study")
  ) {
    return [
      "### Multi-Stage Stratified Sampling Design",
      "",
      "For an empirical study across multiple Nigerian states, a **stratified multi-stage cluster design** balances statistical precision with field logistics:",
      "",
      "1. **Stage 1 — Stratification:** Stratify each selected state by **senatorial district** (or LGAs) and **urban vs rural** classification so every major sub-population is guaranteed representation.",
      "2. **Stage 2 — Primary Sampling Units (PSUs):** Select Enumeration Areas (EAs) or wards within each stratum using **Probability Proportional to Size (PPS)** based on estimated population or household counts.",
      "3. **Stage 3 — Household / Respondent Selection:** Conduct a fresh listing within sampled clusters and draw a systematic random sample of fixed size (for example, 15–20 households per EA).",
      "4. **Sample Size Adjustment for Design Effect:** Multiply the simple random sample size $n_0 = \\frac{Z^2 p(1-p)}{e^2}$ by the **design effect** ($\\text{DEFF} \\approx 1.5\\text{–}2.0$) and adjust for expected non-response (10–15%).",
      "5. **Weighting & Ethics:** Record inverse-probability sampling weights for unbiased estimation, obtain informed consent, and strip direct personal identifiers in line with the **Nigeria Data Protection Act (NDPA) 2023**.",
    ].join("\n");
  }

  // 6. Statistical tests / regression / correlation / ANOVA / t-test
  if (
    q.includes("t-test") ||
    q.includes("ttest") ||
    q.includes("anova") ||
    q.includes("chi-square") ||
    q.includes("regression") ||
    q.includes("correlat") ||
    q.includes("p-value") ||
    q.includes("hypothesis") ||
    q.includes("statistic")
  ) {
    return [
      "### Selecting the Right Statistical Test",
      "",
      "Match your test to the measurement scale and distribution of your variables:",
      "",
      "- **Two groups, numeric outcome:** Use **Welch's independent t-test** (does not assume equal group variances); report the mean difference, 95% confidence interval and **Cohen's d** alongside the p-value.",
      "- **Three or more groups, numeric outcome:** Use **One-way ANOVA** ($F$-test + $\\eta^2$ effect size), or Kruskal-Wallis when groups are heavily skewed.",
      "- **Two categorical variables:** Use **Pearson's Chi-square ($\\chi^2$)** test of independence and **Cramér's V** (verify expected cell counts $\\ge 5$).",
      "- **Continuous outcome with predictors:** Use **OLS Multiple Regression**, checking Variance Inflation Factors (**VIF < 5**) for multicollinearity and plotting residuals against fitted values.",
      "",
      "> **Run directly on your data:** Open the [SYNTRIX AI Lab Statistics Workbench](/ai-lab/statistics) to compute Welch's t-test, ANOVA, Chi-square, Jarque-Bera normality and OLS regression deterministically on your uploaded CSV or Excel file.",
    ].join("\n");
  }

  // 7. Datasets / competitions / courses on SYNTRIX
  if (
    q.includes("dataset") ||
    q.includes("competition") ||
    q.includes("course") ||
    q.includes("certificate") ||
    q.includes("syntrix")
  ) {
    const lines: string[] = [
      "### Working on SYNTRIX",
      "",
      "Here is how to get the most out of the platform:",
      "",
      "- **Datasets (`/datasets`):** Browse attributed Nigerian and African datasets with licence metadata, preview tables and multi-format exports (CSV, JSON, XLSX, ZIP), or [upload a dataset](/datasets/new).",
      "- **Competitions (`/competitions`):** Download training splits, build your model locally or in Python, and submit predictions for automated leaderboard scoring.",
      "- **Learning Centre (`/learning`):** Take structured courses in Python, SQL, statistics and machine learning, then pass graded assessments to earn a verifiable certificate.",
      "- **AI Lab (`/ai-lab`):** Run deterministic descriptive statistics, hypothesis tests, regressions and charts on your own uploaded datasets.",
    ];

    if (context.datasets && context.datasets.length > 0) {
      lines.push(
        "",
        "**Featured datasets currently in the repository:**",
        ...context.datasets
          .slice(0, 4)
          .map((d) => `- [${d.title}](/datasets/${d.slug}) (${d.source_name})`)
      );
    }
    if (context.competitions && context.competitions.length > 0) {
      lines.push(
        "",
        "**Open competitions right now:**",
        ...context.competitions
          .slice(0, 3)
          .map(
            (c) =>
              `- [${c.title}](/competitions/${c.slug}) · Metric: \`${c.evaluation_metric.toUpperCase()}\``
          )
      );
    }
    return lines.join("\n");
  }

  // 8. Attached dataset schema in AI Lab
  if (context.datasetSchema) {
    return [
      "### Dataset-Guided Workflow",
      "",
      "Based on your attached workspace dataset profile:",
      "",
      "```",
      context.datasetSchema.slice(0, 900),
      "```",
      "",
      "**Recommended next steps:**",
      "1. **Check data quality:** Run a *Descriptive & Missing Values* pass in the **Data Analyst** or **Statistics** tab to verify sample sizes, missing shares and duplicate rows.",
      "2. **Test relationships:** Compare numeric measures across categories (Welch t-test / ANOVA) or inspect pairwise correlations before fitting a regression.",
      "3. **Visualise distributions:** Build histograms or box plots in **Visualisation** to spot skewness and IQR outliers.",
      "",
      "Ask me for a specific **Python** script, **SQL** query or **statistical test** naming the exact columns you want to analyse.",
    ].join("\n");
  }

  // 9. Thoughtful general analytical response tailored to the user's question
  return [
    "### Analytical Approach & Practical Steps",
    "",
    `For your question — *"${lastUser.slice(0, 140)}${lastUser.length > 140 ? "…" : ""}"* — follow a structured, reproducible workflow:`,
    "",
    "1. **Define the unit of analysis and target clearly** — confirm granularity (household, LGA, state-month, transaction) so joins and aggregations do not duplicate records.",
    "2. **Profile data quality first** — inspect row counts, missingness shares, duplicate keys and extreme IQR outliers before modelling or running hypothesis tests.",
    "3. **Establish a transparent baseline** — start with interpretable summaries (group medians, Welch's t-test / ANOVA, or regularised linear/tree baselines) and validate with leakage-safe splits.",
    "4. **Document assumptions & sources** — record source attribution, time coverage and any cleaning filters in line with the **Nigeria Data Protection Act 2023**.",
    "",
    "**Want code or a specific method?** Tell me:",
    "- Your **columns and data format** (for example `state`, `date`, `price_ngn` in CSV),",
    "- Whether you want **Python (`pandas` / `scikit-learn`)**, **SQL**, or a **statistical test**,",
    "- Or upload your file in the [AI Lab](/ai-lab) to run live statistics and charts.",
  ].join("\n");
}
