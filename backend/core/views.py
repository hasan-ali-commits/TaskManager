from rest_framework import viewsets, permissions
from rest_framework.decorators import action
from rest_framework.response import Response
from django.utils.dateparse import parse_datetime, parse_date
from .models import Task, RecurrenceException, DailyNoteItem
from .serializers import TaskSerializer, DailyNoteItemSerializer
from .utils import expand_recurring_tasks, get_zone
from rest_framework.views import APIView
from rest_framework import status
from django.contrib.auth import authenticate, login, logout
from django.middleware.csrf import get_token
from rest_framework.exceptions import ValidationError
from .serializers import UserSerializer, RegisterSerializer
from .serializers import RecurrenceExceptionSerializer
from .models import RecurrenceException
from django.utils import timezone
import datetime
import re

#testing
class RegisterView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        get_token(request)
        return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)


class LoginView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        username = request.data.get('username')
        password = request.data.get('password')
        user = authenticate(request, username=username, password=password)
        if user is None:
            return Response({'detail': 'invalid credentials'}, status=status.HTTP_401_UNAUTHORIZED)
        login(request, user)
        get_token(request)
        return Response(UserSerializer(user).data)


class LogoutView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        get_token(request)
        return Response(UserSerializer(request.user).data)


class CsrfTokenView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        token = get_token(request)
        return Response({'csrfToken': token})


class IsOwner(permissions.BasePermission):
    def has_object_permission(self, request, view, obj):
        return obj.user == request.user


class TaskViewSet(viewsets.ModelViewSet):
    serializer_class = TaskSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Task.objects.filter(user=self.request.user).order_by('-date')

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    def _parse_occurrence(self, request):
        occurrence = request.query_params.get('occurrence') or request.data.get('occurrence_date')
        if not occurrence:
            raise ValidationError('occurrence query parameter or occurrence_date field required')
        if ' ' in occurrence and 'T' in occurrence:
            occurrence = occurrence.replace(' ', '+')
        occ_dt = parse_datetime(occurrence)
        if occ_dt is None:
            raise ValidationError('invalid occurrence datetime')
        return occ_dt

    def _save_instance_exception(self, task, request, delete_only=False):
        if not task.is_recurring:
            raise ValidationError('cannot manage instance exceptions for non-recurring tasks')
        occ_dt = self._parse_occurrence(request)
        exception, _ = RecurrenceException.objects.get_or_create(task=task, occurrence_date=occ_dt)
        if delete_only:
            exception.is_deleted = True
            exception.override_data = None
        else:
            exception.is_deleted = False
            override_data = request.data.get('override_data')
            if override_data is None:
                allowed = ['title', 'description', 'date', 'end_date', 'duration_minutes', 'all_day', 'timezone', 'priority', 'status', 'is_recurring', 'recurrence_rule']
                override_data = {k: v for k, v in request.data.items() if k in allowed}
            # normalize legacy status values in override data
            override_data = override_data or {}
            if isinstance(override_data, dict) and override_data.get('status') == 'DONE':
                override_data['status'] = 'COMPLETED'
            exception.override_data = override_data
        exception.save()
        return exception

    @action(detail=False, methods=['get'], url_path='deadlines')
    def deadlines(self, request):
        """Tasks whose deadline falls between start and end (YYYY-MM-DD, inclusive).

        Add pending=1 to list only unfinished tasks (used for the "coming up" bar).
        """
        start = parse_date(request.query_params.get('start') or '')
        end = parse_date(request.query_params.get('end') or '')
        if not start or not end:
            return Response({'detail': 'start and end query params required (YYYY-MM-DD)'}, status=400)
        tasks = Task.objects.filter(user=request.user, deadline__gte=start, deadline__lte=end)
        if request.query_params.get('pending') == '1':
            tasks = tasks.exclude(status='COMPLETED')
        data = [
            {
                'task_id': str(t.id),
                'title': t.title,
                'deadline': t.deadline.isoformat(),
                'priority': t.priority,
                'status': t.status,
                'is_recurring': t.is_recurring,
                'date': t.date.isoformat(),
            }
            for t in tasks.order_by('deadline', 'title')
        ]
        return Response(data)

    @action(detail=False, methods=['get'], url_path='occurrences')
    def occurrences(self, request):
        """Return expanded occurrences for the authenticated user's tasks within a date range.

        Query params: start=ISO_DATE, end=ISO_DATE, optional tz=IANA zone (e.g. Asia/Kolkata)
        """
        start = request.query_params.get('start')
        end = request.query_params.get('end')
        if not start or not end:
            return Response({'detail': 'start and end query params required'}, status=400)

        try:
            # URL encoding may convert '+' to space; restore it for ISO offsets like +00:00
            if ' ' in start and 'T' in start:
                start = start.replace(' ', '+')
            if ' ' in end and 'T' in end:
                end = end.replace(' ', '+')
            start_dt = parse_datetime(start)
            end_dt = parse_datetime(end)
            if start_dt is None or end_dt is None:
                raise ValueError('Invalid datetime')
        except Exception:
            return Response({'detail': 'invalid date format; use ISO datetime'}, status=400)

        tasks = Task.objects.filter(user=request.user)
        exceptions = RecurrenceException.objects.filter(task__in=tasks)

        tz = get_zone(request.query_params.get('tz'))
        occurrences = expand_recurring_tasks(tasks, exceptions, start_dt, end_dt, tz=tz)
        return Response(occurrences)

    def update(self, request, *args, **kwargs):
        if request.query_params.get('mode') == 'instance':
            task = self.get_object()
            exception = self._save_instance_exception(task, request, delete_only=False)
            serializer = RecurrenceExceptionSerializer(exception)
            return Response(serializer.data)
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        if request.query_params.get('mode') == 'instance':
            task = self.get_object()
            exception = self._save_instance_exception(task, request, delete_only=False)
            serializer = RecurrenceExceptionSerializer(exception)
            return Response(serializer.data)
        return super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        if request.query_params.get('mode') == 'instance':
            task = self.get_object()
            self._save_instance_exception(task, request, delete_only=True)
            return Response(status=status.HTTP_204_NO_CONTENT)
        return super().destroy(request, *args, **kwargs)

    @action(detail=True, methods=['get', 'post'], url_path='exceptions')
    def exceptions(self, request, pk=None):
        task = self.get_object()
        if request.method == 'GET':
            exceptions = task.exceptions.all().order_by('occurrence_date')
            serializer = RecurrenceExceptionSerializer(exceptions, many=True)
            return Response(serializer.data)

        # POST create exception for this task
        data = request.data.copy()
        data['task'] = str(task.id)
        serializer = RecurrenceExceptionSerializer(data=data)
        serializer.is_valid(raise_exception=True)
        serializer.save(task=task)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class RecurrenceExceptionViewSet(viewsets.ModelViewSet):
    serializer_class = RecurrenceExceptionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        # only exceptions for tasks owned by the user
        return RecurrenceException.objects.filter(task__user=self.request.user)

    def perform_create(self, serializer):
        task = serializer.validated_data.get('task')
        if task.user != self.request.user:
            raise permissions.PermissionDenied('Cannot create exception for tasks you do not own')
        serializer.save()


class DailyNoteItemViewSet(viewsets.ModelViewSet):
    """Checklist items for the per-day pop-up note.

    List query params: start=YYYY-MM-DD, end=YYYY-MM-DD (inclusive), and
    optional today=YYYY-MM-DD (the user's local date; defaults to the server's).
    Unchecked items from before today are moved onto today before listing, and
    daily items (repeat_daily) get a fresh unticked copy for today.
    """
    serializer_class = DailyNoteItemSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return DailyNoteItem.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    def perform_update(self, serializer):
        item = serializer.save()
        # switching "Daily" on or off applies to every day's copy of the item
        if 'repeat_daily' in serializer.validated_data:
            self.get_queryset().filter(series=item.series).update(repeat_daily=item.repeat_daily)

    def perform_destroy(self, instance):
        # deleting a daily item stops it repeating: its unticked days go too,
        # ticked days stay as a record
        if instance.repeat_daily:
            series = self.get_queryset().filter(series=instance.series)
            series.filter(done=False).delete()
            series.update(repeat_daily=False)
        instance.delete()

    def list(self, request, *args, **kwargs):
        start = parse_date(request.query_params.get('start') or '')
        end = parse_date(request.query_params.get('end') or '')
        if start is None or end is None:
            return Response({'detail': 'start and end query params required (YYYY-MM-DD)'}, status=400)
        today_param = request.query_params.get('today')
        today = parse_date(today_param) if today_param else timezone.localdate()
        if today is None:
            return Response({'detail': 'invalid today; use YYYY-MM-DD'}, status=400)

        DailyNoteItem.roll_over_unfinished(request.user, today)
        items = self.get_queryset().filter(date__gte=start, date__lte=end)
        return Response(self.get_serializer(items, many=True).data)


class AnalyticsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        # optional start/end query params (ISO datetimes)
        start = request.query_params.get('start')
        end = request.query_params.get('end')
        try:
            if not start:
                end_dt = timezone.now()
                start_dt = end_dt - datetime.timedelta(days=30)
            else:
                if ' ' in start and 'T' in start:
                    start = start.replace(' ', '+')
                if ' ' in end and 'T' in end:
                    end = end.replace(' ', '+')
                start_dt = parse_datetime(start) if start else (timezone.now() - datetime.timedelta(days=30))
                end_dt = parse_datetime(end) if end else timezone.now()
            if start_dt is None or end_dt is None:
                raise ValueError('Invalid datetime')
        except Exception:
            return Response({'detail': 'invalid date format; use ISO datetime'}, status=400)

        tasks = Task.objects.filter(user=request.user)
        exceptions = RecurrenceException.objects.filter(task__in=tasks)
        tz = get_zone(request.query_params.get('tz'))
        occurrences = expand_recurring_tasks(tasks, exceptions, start_dt, end_dt, tz=tz)

        total = len(occurrences)
        completed = sum(1 for o in occurrences if o.get('status') == 'COMPLETED')
        completion_rate = round((completed / total) * 100, 2) if total > 0 else 0

        by_priority = {}
        for o in occurrences:
            p = o.get('priority') or 'UNKNOWN'
            by_priority[p] = by_priority.get(p, 0) + 1

        # compute current completion streak (consecutive days with at least one completed occurrence)
        completed_dates = set()
        for o in occurrences:
            if o.get('status') == 'COMPLETED':
                dt = parse_datetime(o.get('date'))
                if dt:
                    completed_dates.add(dt.date())

        streak = 0
        today = timezone.now().date()
        d = today
        while d in completed_dates:
            streak += 1
            d = d - datetime.timedelta(days=1)

        return Response({
            'total_occurrences': total,
            'completed_occurrences': completed,
            'completion_rate_percent': completion_rate,
            'by_priority': by_priority,
            'current_streak_days': streak,
        })


class QuickAddView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        text = (request.data.get('text') or '').strip()
        if not text:
            return Response({'detail': 'text is required'}, status=status.HTTP_400_BAD_REQUEST)

        now = timezone.now()
        date = now
        # simple NLP heuristics
        if re.search(r'\btomorrow\b', text, re.I):
            date = now + datetime.timedelta(days=1)
        elif re.search(r'\btoday\b', text, re.I):
            date = now
        else:
            m = re.search(r'\bin (\d+) days?\b', text, re.I)
            if m:
                days = int(m.group(1))
                date = now + datetime.timedelta(days=days)

        # parse time expressions like 'at 9am' or 'at 9:30 pm'
        tm = re.search(r'at (\d{1,2})(?::(\d{2}))?\s*(am|pm)?', text, re.I)
        if tm:
            hour = int(tm.group(1))
            minute = int(tm.group(2) or 0)
            ampm = tm.group(3)
            if ampm:
                if ampm.lower() == 'pm' and hour < 12:
                    hour += 12
                if ampm.lower() == 'am' and hour == 12:
                    hour = 0
            date = date.replace(hour=hour, minute=minute, second=0, microsecond=0)
        else:
            # default to 09:00 local
            date = date.replace(hour=9, minute=0, second=0, microsecond=0)

        # create task with minimal required fields
        payload = {
            'title': text,
            'date': date.isoformat(),
            'priority': 'IMPORTANT'
        }
        serializer = TaskSerializer(data=payload)
        serializer.is_valid(raise_exception=True)
        task = serializer.save(user=request.user)
        return Response(TaskSerializer(task).data, status=status.HTTP_201_CREATED)
