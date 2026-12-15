import os

# A developer's backend/.env may select a different weather source (e.g. WEATHER_SOURCE=nws).
# Tests must not depend on it: they run against the defaults and set the source themselves.
os.environ.pop("WEATHER_SOURCE", None)
os.environ.pop("REQUIRE_SIGN_IN", None)
