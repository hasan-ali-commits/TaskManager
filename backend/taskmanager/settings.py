import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def env_list(name, default=''):
    """Read a comma-separated setting, e.g. "a.com,b.com" -> ['a.com', 'b.com']."""
    return [item.strip() for item in os.environ.get(name, default).split(',') if item.strip()]


# On your computer nothing needs setting: DEBUG is on and SQLite is used.
# Online (Render) these come from environment variables, see render.yaml and DEPLOY.md.
DEBUG = os.environ.get('DJANGO_DEBUG', '1') == '1'

SECRET_KEY = os.environ.get('DJ_SECRET', 'replace-me-for-dev')
if not DEBUG and SECRET_KEY == 'replace-me-for-dev':
    raise RuntimeError('Set the DJ_SECRET environment variable before running with DJANGO_DEBUG=0')

ALLOWED_HOSTS = env_list('DJANGO_ALLOWED_HOSTS', '*' if DEBUG else '.onrender.com')

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'rest_framework',
    'corsheaders',
    'core',
]

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

# WhiteNoise serves the admin's CSS/JS online; skipped locally if it isn't installed
try:
    import whitenoise  # noqa: F401
    MIDDLEWARE.insert(MIDDLEWARE.index('django.middleware.security.SecurityMiddleware') + 1, 'whitenoise.middleware.WhiteNoiseMiddleware')
except ImportError:
    pass

ROOT_URLCONF = 'taskmanager.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'taskmanager.wsgi.application'

DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': BASE_DIR / 'db.sqlite3',
    }
}
# Online: Render gives a PostgreSQL address in DATABASE_URL, which replaces SQLite
if os.environ.get('DATABASE_URL'):
    import dj_database_url
    DATABASES['default'] = dj_database_url.config(conn_max_age=600, ssl_require=True)

AUTH_PASSWORD_VALIDATORS = []

LANGUAGE_CODE = 'en-us'

TIME_ZONE = 'UTC'

USE_I18N = True

USE_TZ = True

STATIC_URL = '/static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'  # "collectstatic" gathers admin CSS here; WhiteNoise serves it

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': [
        'rest_framework.authentication.SessionAuthentication',
    ],
}

# Websites allowed to talk to this backend. Locally: the Vite dev server.
# Online: add your Vercel address in FRONTEND_ORIGINS, e.g. https://taskmanager.vercel.app
LOCAL_ORIGINS = ['http://localhost:5173', 'http://localhost:5174']
FRONTEND_ORIGINS = env_list('FRONTEND_ORIGINS')

CORS_ALLOW_ALL_ORIGINS = False
CORS_ALLOWED_ORIGINS = LOCAL_ORIGINS + FRONTEND_ORIGINS
CORS_ALLOW_CREDENTIALS = True
CSRF_TRUSTED_ORIGINS = LOCAL_ORIGINS + FRONTEND_ORIGINS

if not DEBUG:
    # Render and Vercel talk HTTPS; send login cookies only over HTTPS
    SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
