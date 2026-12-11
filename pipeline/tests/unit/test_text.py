import pandas as pd

from tilt_pipeline import text as T

UNIVERSE = pd.DataFrame({
    "symbol": ["BTC", "ETH", "SUI", "NEAR", "LINK", "GRAM"],
    "name": ["Bitcoin", "Ethereum", "Sui", "NEAR Protocol", "Chainlink", "Gram (prev. Toncoin)"],
})


def news(*items):
    return pd.DataFrame([{"article_id": str(i), "title": t, "description": d}
                         for i, (t, d) in enumerate(items)])


def tags_for(title, description=""):
    t = T.tag_articles(news((title, description)), UNIVERSE)
    return sorted(t["symbol"])


def test_clean_text_strips_html_entities_and_gnews_truncation():
    assert T.clean_text("<p>Bitcoin &amp; Ether</p>  rally ... [1862 chars]") == "Bitcoin & Ether rally"
    assert T.clean_text(None) == ""
    assert T.article_text("Title", "Body") == "Title. Body"


def test_articles_can_mention_several_coins():
    assert tags_for("Bitcoin and Ethereum ETFs see inflows") == ["BTC", "ETH"]
    assert tags_for("ETH/BTC ratio hits a low") == ["BTC", "ETH"]
    assert tags_for("Ether slides as $BTC holds") == ["BTC", "ETH"]


def test_common_word_names_need_capitals_or_cashtag():
    assert tags_for("Prices near a key level; link in bio") == ["MARKET"]
    assert tags_for("Sui rallies as NEAR stalls") == ["NEAR", "SUI"]
    assert tags_for("traders eye $SUI") == ["SUI"]
    assert tags_for("Chainlink oracle upgrade") == ["LINK"]


def test_parenthetical_names():
    assert tags_for("Toncoin jumps") == ["GRAM"]
    assert tags_for("Gram rebrand completes") == ["GRAM"]


def test_macro_and_unmatched_go_to_market_and_spam_is_dropped():
    assert tags_for("Federal Reserve holds interest rates") == ["MARKET"]
    t = T.tag_articles(news(("Bitcoin slips after CPI print", "")), UNIVERSE)
    assert sorted(t["symbol"]) == ["BTC", "MARKET"] and t["is_macro"].all()
    assert tags_for("Crypto markets drift") == ["MARKET"]
    assert tags_for("Make quick crypto profits with Bitcoin") == []
