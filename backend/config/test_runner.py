from django.conf import settings
from django.test.runner import DiscoverRunner


class IsolatedRunner(DiscoverRunner):
    """Runs tests against the defaults, whatever a developer's backend/.env says.

    settings.py reads .env when it is imported, so values that become settings (not
    ones read later from the environment) have to be reset here.
    """

    def setup_test_environment(self, **kwargs):
        super().setup_test_environment(**kwargs)
        settings.REQUIRE_SIGN_IN = False
