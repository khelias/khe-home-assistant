"""Energia view in A3's look (ADR-007, ADR-008, ADR-020)."""

from . import entities as E
from .primitives import BACKGROUND, COLUMNS, card, section

PERIOD = {
    "consumption": E.CONSUMPTION,
    "cost": E.COST,
    "price": E.PRICE_STAT,
    "since": E.SINCE,
}


def energia():
    """Energia: the month, any period in €, kWh or cents beside it, and who used what in it."""
    return {
        "title": "Energia",
        "path": "energia",
        "icon": "mdi:lightning-bolt",
        "type": "sections",
        "max_columns": COLUMNS,
        "background": BACKGROUND,
        "sections": [
            section(
                [
                    card(
                        "month-card",
                        title="Energia",
                        month=E.MONTH,
                        today=E.TODAY,
                        yesterday=E.YESTERDAY,
                        consumption=E.CONSUMPTION,
                        cost=E.COST,
                        grid_options={"columns": "full"},
                    ),
                ]
            ),
            section(
                [
                    card(
                        "period-card",
                        **PERIOD,
                        bands=list(E.PRICE_BANDS),
                        energy_path="/energy",
                        grid_options={"columns": "full"},
                    ),
                ],
                span=2,
            ),
            section(
                [
                    card(
                        "split-card",
                        **PERIOD,
                        fresh=E.STALE,
                        parts=[
                            {
                                "name": "Boiler",
                                "statistic": E.BOILER_MONTH,
                                "kind": "month_counter",
                                "icon": "flame",
                                "color": "orange",
                                "view": "/lovelace/soojuspump",
                            },
                            {
                                "name": "Ventilatsioon",
                                "statistic": E.VENT_MONTH,
                                "icon": "vent",
                                "color": "blue",
                                "view": "/lovelace/ventilatsioon",
                            },
                            {
                                "name": "Järelküte",
                                "statistic": E.HEATER_MONTH,
                                "icon": "thermometer",
                                "color": "red",
                                "view": "/lovelace/ventilatsioon",
                                "hide_zero": True,
                            },
                            *[
                                {
                                    "name": name,
                                    "statistic": statistic,
                                    "icon": icon,
                                    "color": color,
                                    "since": since,
                                    "hide_zero": True,
                                }
                                for statistic, name, icon, color, since in E.PLUGS
                            ],
                        ],
                        grid_options={"columns": "full"},
                    ),
                ]
            ),
        ],
    }
