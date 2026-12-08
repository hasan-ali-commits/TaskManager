"""Pack one account and all its data into a JSON file, ready to load into another database.

Usage (from the backend folder):
    python export_my_data.py "hasan ali"
Then load it somewhere else with:
    python manage.py loaddata my_data.json

The file holds the account's password hash, so it is ignored by git: never commit or share it.
Users are matched by username, so loading it twice updates the same account instead of copying it.
"""
import os
import sys

import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'taskmanager.settings')
django.setup()

from django.contrib.auth import get_user_model  # noqa: E402
from django.core import serializers  # noqa: E402

from core.models import Task, RecurrenceException, Deadline, DailyNoteItem  # noqa: E402


def main():
    if len(sys.argv) < 2:
        print('Give the username, e.g.: python export_my_data.py "hasan ali"')
        sys.exit(1)
    username = sys.argv[1]
    out_file = sys.argv[2] if len(sys.argv) > 2 else 'my_data.json'

    User = get_user_model()
    try:
        user = User.objects.get(username=username)
    except User.DoesNotExist:
        print(f'No account called "{username}". Accounts here: {", ".join(User.objects.values_list("username", flat=True))}')
        sys.exit(1)

    tasks = list(Task.objects.filter(user=user))
    exceptions = list(RecurrenceException.objects.filter(task__user=user))
    deadlines = list(Deadline.objects.filter(user=user))
    notes = list(DailyNoteItem.objects.filter(user=user))

    # natural keys: the user is saved by username (not by id number),
    # so it fits into a database that already has other accounts
    data = serializers.serialize(
        'json',
        [user] + tasks + exceptions + deadlines + notes,
        indent=2,
        use_natural_foreign_keys=True,
        use_natural_primary_keys=True,
    )
    with open(out_file, 'w', encoding='utf-8') as f:
        f.write(data)

    print(f'Saved "{username}" to {out_file}: {len(tasks)} tasks, {len(exceptions)} single-day changes, '
          f'{len(deadlines)} deadlines, {len(notes)} side quests.')


if __name__ == '__main__':
    main()
