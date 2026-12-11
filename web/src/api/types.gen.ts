/* Generated from schema/*.schema.json by scripts/gen-types.mjs. Do not edit by hand;
 * run `npm run types` after changing a schema. */
/* eslint-disable */

// coin.schema.json
export interface CoinDetail {
  schema_version: string;
  symbol: string;
  name: string;
  as_of: string;
  ohlcv: {
    date: string[];
    open: (number | null)[];
    high: (number | null)[];
    low: (number | null)[];
    close: number[];
    volume_usd: (number | null)[];
    partial_last: boolean;
  };
  features: {
    date: string[];
    return: (number | null)[];
    volatility_14: (number | null)[];
    momentum_14: (number | null)[];
    var_5: (number | null)[];
    drawdown: (number | null)[];
    sentiment: (number | null)[];
  };
  predictions: {
    date: string[];
    target: 'next_day_return';
    actual: (number | null)[];
    OLS: (number | null)[];
    RIDGE: (number | null)[];
    GBR: (number | null)[];
  };
  signals_latest: {
    OLS: 0 | 1 | null;
    RIDGE: 0 | 1 | null;
    GBR: 0 | 1 | null;
  };
  signal_date: string | null;
  news_ids: string[];
}

// coins_index.schema.json
export interface CoinsIndex {
  schema_version: string;
  as_of: string;
  /**
   * @minItems 1
   */
  coins: [
    {
      symbol: string;
      name: string;
      rank: number | null;
      image_url: string | null;
      close: number;
      return_1d: number | null;
      return_7d: number | null;
      volatility_14: number | null;
      sentiment: number | null;
      sentiment_label: 'Extreme Fear' | 'Fear' | 'Neutral' | 'Greed' | 'Extreme Greed';
      articles_7d: number;
      signals: {
        OLS: 0 | 1 | null;
        RIDGE: 0 | 1 | null;
        GBR: 0 | 1 | null;
      };
      /**
       * @maxItems 8
       */
      sparkline_7d: (number | null)[];
      price_source: 'kraken' | 'coingecko';
    },
    ...{
      symbol: string;
      name: string;
      rank: number | null;
      image_url: string | null;
      close: number;
      return_1d: number | null;
      return_7d: number | null;
      volatility_14: number | null;
      sentiment: number | null;
      sentiment_label: 'Extreme Fear' | 'Fear' | 'Neutral' | 'Greed' | 'Extreme Greed';
      articles_7d: number;
      signals: {
        OLS: 0 | 1 | null;
        RIDGE: 0 | 1 | null;
        GBR: 0 | 1 | null;
      };
      /**
       * @maxItems 8
       */
      sparkline_7d: (number | null)[];
      price_source: 'kraken' | 'coingecko';
    }[]
  ];
}

// market.schema.json
export interface Market {
  schema_version: string;
  as_of: string;
  sentiment: {
    latest: number | null;
    label: 'Extreme Fear' | 'Fear' | 'Neutral' | 'Greed' | 'Extreme Greed';
    change_24h: number | null;
    articles_24h: number;
    series: {
      date: string[];
      market: (number | null)[];
      all_coins: (number | null)[];
      articles: number[];
    };
  };
  breadth: {
    up_24h: number;
    down_24h: number;
    total: number;
  };
  /**
   * @maxItems 10
   */
  top_gainers: {
    symbol: string;
    name: string;
    close: number;
    return_1d: number | null;
    sentiment: number | null;
  }[];
  /**
   * @maxItems 10
   */
  top_losers: {
    symbol: string;
    name: string;
    close: number;
    return_1d: number | null;
    sentiment: number | null;
  }[];
}

// meta.schema.json
export interface Meta {
  schema_version: string;
  generated_at: string;
  job: 'hourly' | 'daily' | 'manual';
  next_run_estimate: string;
  pipeline_commit: string | null;
  data_window: {
    ohlcv_from: string;
    ohlcv_to: string;
    news_from: string | null;
  };
  files: {
    [k: string]:
      | {
          etag: string;
          updated_at: string;
        }
      | undefined;
  };
  status: {
    ok: boolean;
    warnings: string[];
  };
  /**
   * @minItems 1
   */
  attribution: [string, ...string[]];
}

// news_latest.schema.json
export interface NewsLatest {
  schema_version: string;
  as_of: string;
  /**
   * @maxItems 200
   */
  articles: {
    id: string;
    title: string;
    snippet: string;
    url: string;
    source: string | null;
    provider: 'gnews';
    image_url: string | null;
    published_at: string;
    /**
     * @minItems 1
     */
    symbols: [string, ...string[]];
    is_macro: boolean;
    sentiment: {
      compound: number | null;
      pos: number | null;
      neg: number | null;
      neu: number | null;
      label: 'Extreme Fear' | 'Fear' | 'Neutral' | 'Greed' | 'Extreme Greed';
    };
  }[];
}

// strategies.schema.json
export interface Strategies {
  schema_version: string;
  as_of: string;
  target: 'next_day_return';
  train_window: {
    from: string;
    to: string;
  };
  test_window: {
    from: string;
    to: string;
  };
  signal_date: string;
  cost_bps: number;
  features: string[];
  /**
   * @minItems 4
   * @maxItems 4
   */
  strategies: [
    {
      id: 'EW' | 'OLS' | 'RIDGE' | 'GBR';
      label: string;
      metrics: {
        total_return: number | null;
        ann_return: number | null;
        ann_vol: number | null;
        sharpe: number | null;
        sortino: number | null;
        max_drawdown: number | null;
        hit_rate: number | null;
        days: number;
      };
      model_fit: null | {
        test_rmse: number | null;
        test_r2: number | null;
        direction_accuracy: number | null;
      };
    },
    {
      id: 'EW' | 'OLS' | 'RIDGE' | 'GBR';
      label: string;
      metrics: {
        total_return: number | null;
        ann_return: number | null;
        ann_vol: number | null;
        sharpe: number | null;
        sortino: number | null;
        max_drawdown: number | null;
        hit_rate: number | null;
        days: number;
      };
      model_fit: null | {
        test_rmse: number | null;
        test_r2: number | null;
        direction_accuracy: number | null;
      };
    },
    {
      id: 'EW' | 'OLS' | 'RIDGE' | 'GBR';
      label: string;
      metrics: {
        total_return: number | null;
        ann_return: number | null;
        ann_vol: number | null;
        sharpe: number | null;
        sortino: number | null;
        max_drawdown: number | null;
        hit_rate: number | null;
        days: number;
      };
      model_fit: null | {
        test_rmse: number | null;
        test_r2: number | null;
        direction_accuracy: number | null;
      };
    },
    {
      id: 'EW' | 'OLS' | 'RIDGE' | 'GBR';
      label: string;
      metrics: {
        total_return: number | null;
        ann_return: number | null;
        ann_vol: number | null;
        sharpe: number | null;
        sortino: number | null;
        max_drawdown: number | null;
        hit_rate: number | null;
        days: number;
      };
      model_fit: null | {
        test_rmse: number | null;
        test_r2: number | null;
        direction_accuracy: number | null;
      };
    },
    ...{
      id: 'EW' | 'OLS' | 'RIDGE' | 'GBR';
      label: string;
      metrics: {
        total_return: number | null;
        ann_return: number | null;
        ann_vol: number | null;
        sharpe: number | null;
        sortino: number | null;
        max_drawdown: number | null;
        hit_rate: number | null;
        days: number;
      };
      model_fit: null | {
        test_rmse: number | null;
        test_r2: number | null;
        direction_accuracy: number | null;
      };
    }[]
  ];
  equity_curves: {
    date: string[];
    EW: (number | null)[];
    OLS: (number | null)[];
    RIDGE: (number | null)[];
    GBR: (number | null)[];
  };
  rolling: {
    date: string[];
    sharpe_30d: {
      EW: (number | null)[];
      OLS: (number | null)[];
      RIDGE: (number | null)[];
      GBR: (number | null)[];
    };
    vol_30d: {
      EW: (number | null)[];
      OLS: (number | null)[];
      RIDGE: (number | null)[];
      GBR: (number | null)[];
    };
  };
  correlation: {
    labels: ('EW' | 'OLS' | 'RIDGE' | 'GBR')[];
    matrix: (number | null)[][];
  };
  current_signals: {
    strategy: 'OLS' | 'RIDGE' | 'GBR';
    symbol: string;
  }[];
  disclaimer: string;
}

// summary.schema.json
export interface Summary {
  schema_version: string;
  as_of: string;
  method: 'gemini' | 'template';
  model: string | null;
  headline: string;
  /**
   * @minItems 1
   * @maxItems 4
   */
  paragraphs: [string, ...string[]];
  /**
   * @maxItems 6
   */
  key_points: {
    text: string;
    refs: string[];
  }[];
  sources: {
    id: string;
    title: string;
    url: string;
  }[];
}
