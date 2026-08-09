"""
mock_data.py
============
تولید حجم قابل قبولی از داده ساختگی (فیک) برای سامانه مدیریت آزمایشگاه بتن (LIMS)
بر پایه مدل‌های فعلی بک‌اند، به‌گونه‌ای که همه سناریوهای ممکن پوشش داده شود.

سلسله‌مراتب داده:
    Project → StructuralMember → PourSeries → Mold → TestExecution
                              ↘ Sample
    + Client / Factory / LabProfile / Equipment / CuringTank / Report
    + LabRequest / Transaction / Notification / Ticket / ActivityLog

اجرا:
    python mock_data.py                # ساخت داده‌های فیک
    python mock_data.py --clear        # حذف داده‌های فیک قبلی و ساخت مجدد
    python mock_data.py --count 12     # تعداد پروژه (پیش‌فرض ۱۲)
    python mock_data.py --fast         # بدون چاپ جزئیات

همه داده‌ها با پیشوند mock_ / MOCK مشخص می‌شوند تا قابل پاک‌سازی باشند.
"""

import os
import random
import sys

# نمایش صحیح متن فارسی در ترمینال‌های ویندوز
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'core.settings.development')

import django  # noqa: E402

django.setup()

from datetime import timedelta  # noqa: E402

from django.contrib.auth.models import User  # noqa: E402
from django.utils import timezone  # noqa: E402

from api.models import (  # noqa: E402
    LabProfile, Profile, Factory, Client, Project, ProjectSettings,
    StructuralMember, Sample, PourSeries, Mold, SamplingSeries,
    SampleType, TestType, AcceptanceCriteria, TestExecution,
    Equipment, MaintenanceRecord, CuringTank, CuringRecord,
    LabRequest, Report, ReportRevision, Transaction, Notification,
    Ticket, TicketMessage, ActivityLog,
)
from api.services.auth_service import ProfileService  # noqa: E402
from utils.naming import generate_mold_identifier  # noqa: E402

NOW = timezone.now()
TODAY = NOW.date()

random.seed(2025)

MOCK_USER_PREFIX = 'mock_'

VERBOSE = '--fast' not in sys.argv


def log(msg: str) -> None:
    if VERBOSE:
        print(msg)


def clr(text: str) -> str:
    return f'\033[92m{text}\033[0m'


def is_clear_mode() -> bool:
    return '--clear' in sys.argv


def project_count() -> int:
    try:
        i = sys.argv.index('--count')
        return max(2, min(int(sys.argv[i + 1]), 40))
    except (ValueError, IndexError):
        return 12


def pick(population, n):
    return random.sample(population, min(n, len(population)))


# ---------------------------------------------------------------------------
# پاک‌سازی
# ---------------------------------------------------------------------------

def clear_mock():
    """حذف همه داده‌های فیک قبلی (از پایین‌ترین سطح به بالا)."""
    TicketMessage.objects.filter(ticket__title__startswith='[فیک]').delete()
    Ticket.objects.filter(title__startswith='[فیک]').delete()
    Notification.objects.filter(title__startswith='[فیک]').delete()
    ActivityLog.objects.filter(object_repr__startswith='[فیک]').delete()
    CuringRecord.objects.filter(tank__code__startswith='MOCK-TANK').delete()
    CuringTank.objects.filter(code__startswith='MOCK-TANK').delete()
    MaintenanceRecord.objects.filter(equipment__code__startswith='MOCK').delete()
    Equipment.objects.filter(code__startswith='MOCK').delete()
    # حذف پروژه‌ها؛ به‌صورت آبشاری گزارش/تراکنش/آزمون/قالب/ریز/نمونه/عضو/تنظیمات حذف می‌شوند
    Project.objects.filter(file_number__startswith='MOCK').delete()
    AcceptanceCriteria.objects.filter(name__startswith='مقاومت فشاری').delete()
    TestType.objects.filter(code__startswith='MOCK').delete()
    SampleType.objects.filter(code__startswith='MOCK').delete()
    Client.objects.filter(name__startswith='کارفرمای فیک').delete()
    Factory.objects.filter(name__startswith='کارخانه فیک').delete()
    User.objects.filter(username__startswith=MOCK_USER_PREFIX).delete()
    log(clr('داده‌های فیک قبلی حذف شدند.'))


# ---------------------------------------------------------------------------
# لایه پایه: کاربران، آزمایشگاه، کارخانه‌ها، مشتری‌ها، کاتالوگ، دستگاه، مخزن
# ---------------------------------------------------------------------------

def make_user(username, role=None, lab=None, factory=None, first='', last=''):
    user, created = User.objects.get_or_create(
        username=username,
        defaults={'password': '!', 'first_name': first, 'last_name': last},
    )
    if created:
        user.set_password('mock12345')
        user.save()
    ProfileService.ensure_profile(user, role=role, lab=lab, factory=factory)
    return user


def create_foundation():
    lab_user = make_user('mock_lab', role='lab_manager', first='مدیر', last='آزمایشگاه')
    lab, _ = LabProfile.objects.get_or_create(
        user=lab_user,
        defaults={
            'lab_name': 'آزمایشگاه فیک بتن مرکزی',
            'lab_mobile_number': '09120000999',
            'lab_address': 'تهران، خیابان آزادی',
            'province': 'تهران',
            'city': 'تهران',
        },
    )
    ProfileService.ensure_profile(lab_user, role='lab_manager', lab=lab)

    make_user('mock_admin', role='admin', first='مدیر', last='سامانه')
    techs = [
        make_user('mock_tech1', role='technician', lab=lab, first='احمد', last='تکنسین'),
        make_user('mock_tech2', role='technician', lab=lab, first='مریم', last='تکنسین'),
        make_user('mock_tech3', role='technician', lab=lab, first='رضا', last='تکنسین'),
        make_user('mock_tech4', role='technician', lab=lab, first='سارا', last='تکنسین'),
    ]
    eng = make_user('mock_eng', role='engineer', lab=lab, first='مهندس', last='ناظر')
    qm = make_user('mock_qm', role='quality_manager', lab=lab, first='کارشناس', last='کیفیت')
    reception = make_user('mock_reception', role='reception', lab=lab, first='پذیرش', last='آزمایشگاه')
    supervisor = make_user('mock_supervisor', role='supervisor', first='ناظر', last='مالک')
    readonly = make_user('mock_readonly', role='readonly', first='فقط', last='خواندنی')
    client_user = make_user('mock_client', role='client', first='کارفرما', last='فیک')

    factories = []
    for i, name in enumerate(['کارخانه فیک پارس', 'کارخانه فیک البرز', 'کارخانه فیک مهر', 'کارخانه فیک کیا']):
        mgr = make_user(f'mock_fm{i}', role='factory_manager', first='مدیر', last=f'کارخانه {i + 1}')
        factory, _ = Factory.objects.get_or_create(
            name=name,
            defaults={'manager': mgr, 'phone_number': f'021-{random.randint(1000000, 9999999)}', 'address': 'تهران، کیلومتر ۲۰ جاده مخصوص'},
        )
        factories.append(factory)

    clients = []
    for i in range(8):
        c, _ = Client.objects.get_or_create(
            name=f'کارفرمای فیک {i + 1}',
            defaults={
                'client_type': random.choice(['company', 'government', 'private']),
                'contact_person': f'رابط {i + 1}',
                'phone_number': f'021-{random.randint(1000000, 9999999)}',
                'email': f'client{i + 1}@fake.ir',
                'address': 'تهران، شهرک غرب',
                'tax_id': f'TAX-{random.randint(10000000, 99999999)}',
            },
        )
        clients.append(c)

    create_catalog()
    equipment = create_equipment(techs)
    tanks = create_curing_tanks()

    return {
        'lab': lab, 'lab_user': lab_user, 'techs': techs, 'eng': eng,
        'qm': qm, 'reception': reception, 'client_user': client_user,
        'factories': factories, 'clients': clients, 'equipment': equipment,
        'tanks': tanks,
    }


def create_catalog():
    for code, name in [('MOCK-CUBE', 'نمونه مکعبی بتن'), ('MOCK-CYL', 'نمونه استوانه‌ای بتن'),
                       ('MOCK-SLUMP', 'اسلامپ بتن'), ('MOCK-MORTAR', 'نمونه ملات')]:
        SampleType.objects.get_or_create(code=code, defaults={'name': name, 'description': 'دسته‌بندی فیک', 'is_active': True})

    test_specs = [
        ('MOCK-COMPRESSION', 'آزمون فشاری', 'concrete', 'MPa', 'ASTM C39'),
        ('MOCK-FLEXURAL', 'آزمون خمشی', 'concrete', 'MPa', 'ASTM C78'),
        ('MOCK-SPLITTING', 'کششی دو نیمه', 'concrete', 'MPa', 'ASTM C496'),
        ('MOCK-SLUMP-TEST', 'اسلامپ', 'concrete', 'mm', 'ASTM C143'),
        ('MOCK-DENSITY', 'چگالی', 'concrete', 'kg/m3', 'BS 1881-114'),
        ('MOCK-ABSORPTION', 'جذب آب', 'concrete', '%', 'ASTM C642'),
        ('MOCK-REBOUND', 'چکش اشمیت', 'concrete', '-', 'EN 12504-2'),
        ('MOCK-CEMENT', 'آزمون سیمان', 'cement', '-', 'EN 196'),
    ]
    types = []
    for code, name, category, unit, ref in test_specs:
        tt, _ = TestType.objects.get_or_create(
            code=code,
            defaults={'name': name, 'category': category, 'unit': unit, 'method_reference': ref, 'is_active': True},
        )
        types.append(tt)
    # معیار پذیرش برای آزمون فشاری
    for name, params in [
        ('مقاومت فشاری C25', {'class_grade': 'C25', 'min_strength': 25.0}),
        ('مقاومت فشاری C30', {'class_grade': 'C30', 'min_strength': 30.0}),
        ('مقاومت فشاری C35', {'class_grade': 'C35', 'min_strength': 35.0}),
    ]:
        AcceptanceCriteria.objects.get_or_create(
            name=name,
            defaults={'test_type': next(t for t in types if t.code == 'MOCK-COMPRESSION'), 'standard_name': 'ACI 318', 'params': params},
        )
    return types


def create_equipment(techs):
    equip_specs = [
        ('MOCK-PRESS-1', 'دستگاه فشاری بتن', 'Toni Technik', 'NOVA', 'SN-9001', 'active'),
        ('MOCK-PRESS-2', 'دستگاه فشاری ۲۰۰ تن', 'Controls', '50-C200', 'SN-9002', 'active'),
        ('MOCK-FLEX', 'دستگاه خمش', 'UTEST', 'UTC-4000', 'SN-9003', 'active'),
        ('MOCK-SLUMP', 'مخروط اسلامپ', 'LabTech', 'ST-1', 'SN-9004', 'active'),
        ('MOCK-OVEN', 'آون آزمایشگاهی', 'Memmert', 'UN-55', 'SN-9005', 'maintenance'),
        ('MOCK-BALANCE', 'ترازوی دقیق', 'Mettler', 'ME-2002', 'SN-9006', 'active'),
        ('MOCK-HAMMER', 'چکش اشمیت', 'Proceq', 'N', 'SN-9007', 'out_of_service'),
        ('MOCK-UPV', 'دستگاه فراصوت', 'Pundit', 'PL-200', 'SN-9008', 'active'),
        ('MOCK-CUR', 'مخزن عمل‌آوری', 'خودساخت', 'C-1', 'SN-9009', 'retired'),
    ]
    equipment = []
    cal_deltas = [-5, 10, 30, 60, 90, 150, 300]  # برخی کالیبراسیون منقضی
    for code, name, manu, model, sn, status in equip_specs:
        eq, _ = Equipment.objects.get_or_create(
            code=code,
            defaults={
                'name': name, 'manufacturer': manu, 'model': model, 'serial_number': sn,
                'calibration_date': TODAY - timedelta(days=random.randint(60, 400)),
                'next_calibration_date': TODAY + timedelta(days=random.choice(cal_deltas)),
                'status': status,
            },
        )
        equipment.append(eq)
    for eq in equipment[:5]:
        MaintenanceRecord.objects.get_or_create(
            equipment=eq,
            maintenance_type=random.choice(['calibration', 'maintenance', 'repair']),
            date=TODAY - timedelta(days=random.randint(20, 180)),
            defaults={
                'technician': random.choice(techs),
                'next_due_date': TODAY + timedelta(days=random.randint(0, 150)),
                'notes': 'نگهداری دوره‌ای فیک',
            },
        )
    return equipment


def create_curing_tanks():
    tanks = []
    for code, name in [('MOCK-TANK-1', 'مخزن عمل‌آوری شماره ۱'), ('MOCK-TANK-2', 'مخزن عمل‌آوری شماره ۲'),
                       ('MOCK-TANK-3', 'مخزن عمل‌آوری رطوبتی')]:
        tank, _ = CuringTank.objects.get_or_create(
            code=code,
            defaults={'name': name, 'capacity': random.choice([20, 40, 60]), 'water_temperature': round(random.uniform(19, 23), 1),
                      'location': 'اتاق عمل‌آوری', 'is_active': True},
        )
        tanks.append(tank)
    return tanks


# ---------------------------------------------------------------------------
# سلسله‌مراتب: عضو سازه‌ای → نمونه → ریز بتن → قالب
# ---------------------------------------------------------------------------

MEMBER_TYPES = ['foundation', 'column', 'beam', 'wall', 'slab', 'stair', 'other']
MEMBER_TYPE_LABELS = {'foundation': 'فنداسیون', 'column': 'ستون', 'beam': 'تیر', 'wall': 'دیوار',
                      'slab': 'سقف', 'stair': 'پله', 'other': 'سایر'}

SAMPLE_STATUSES = ['created', 'received', 'waiting', 'stored', 'curing', 'ready_for_test',
                   'testing', 'completed', 'reported', 'archived', 'cancelled']


def decide_mold_outcome(pour_date, age, done_rate, overdue_rate):
    """تصمیم‌گیری برای وضعیت قالب؛ همه سناریوها را پوشش می‌دهد."""
    deadline = pour_date + timedelta(days=age)
    r = random.random()
    if r < done_rate:  # انجام شده
        status = random.choices(['completed', 'rejected'], weights=[9, 1])[0]
        completed_at = deadline - timedelta(hours=random.randint(1, 36))
        return {
            'status': status, 'completed_at': completed_at,
            'breaking_load': 0.0 if status == 'rejected' else round(random.uniform(25, 48), 1),
        }
    if deadline.date() < TODAY:  # موعد گذشته
        if random.random() < overdue_rate:
            return {'status': 'overdue', 'completed_at': None, 'breaking_load': 0.0}
        return {'status': random.choice(['pending', 'in_progress']), 'completed_at': None, 'breaking_load': 0.0}
    if deadline.date() == TODAY:  # سررسید امروز
        return {'status': random.choices(['pending', 'in_progress'], weights=[7, 3])[0], 'completed_at': None, 'breaking_load': 0.0}
    # آینده
    return {'status': random.choices(['pending', 'in_progress'], weights=[8, 2])[0], 'completed_at': None, 'breaking_load': 0.0}


def build_hierarchy(project, ctx, members_count, pours_per_member, ages,
                    done_rate, overdue_rate, empty=False, samples_only=False):
    """ساخت عضوهای سازه‌ای + نمونه + ریز بتن + قالب برای یک پروژه."""
    molds_created = 0
    for m in range(members_count):
        member_type = MEMBER_TYPES[m % len(MEMBER_TYPES)]
        member_name = f'{MEMBER_TYPE_LABELS[member_type]} {m + 1}'
        member, _ = StructuralMember.objects.get_or_create(
            project=project,
            name=member_name,
            defaults={'member_type': member_type, 'description': f'عضو فیک {member_name}'},
        )

        casting = NOW - timedelta(days=random.randint(10, 120))
        sample_status = random.choices(SAMPLE_STATUSES, weights=[2, 8, 8, 5, 10, 8, 6, 12, 6, 3, 2])[0]
        sample, _ = Sample.objects.get_or_create(
            project=project,
            category=member_name,
            defaults={
                'date': casting,
                'casting_date': casting,
                'sampling_date': casting,
                'receiving_date': casting + timedelta(hours=random.randint(1, 24)),
                'status': sample_status,
                'current_location': random.choice(['آزمایشگاه', 'محل اجرا', 'اتاق عمل‌آوری', 'خروجی']),
                'sampling_volume': random.choice([30, 60, 70, 120, 150]),
                'cement_grade': random.choice(['350', '400', '450', '500']),
                'cement_type': random.choice(['تیپ ۱', 'تیپ ۲', 'تیپ ۵']),
                'weather_condition': random.choice(['آفتابی', 'ابری', 'بارانی', 'گردوخاک']),
                'ambient_temperature': round(random.uniform(10, 38), 1),
                'concrete_factory': project.factory.name if project.factory else 'کارخانه فیک',
                'specimen_type': random.choice(['cube', 'cylinder']),
                'specimen_size': random.choice(['cube_15', 'cyl_300_150', 'cyl_200_100']),
                'sampling_location': 'محل اجرا',
                'concrete_production_method': random.choice(['factory_batching', 'manual']),
                'technician': random.choice(ctx['techs']),
                'responsible_engineer': ctx['eng'],
                'description': f'نمونه فیک {member_name} پروژه {project.project_name}',
            },
        )
        if samples_only:
            continue

        # سری نمونه (سنتی) + ریز بتن
        SamplingSeries.objects.get_or_create(
            sample=sample,
            name='تراک فیک ۱',
            defaults={'concrete_temperature': round(random.uniform(5, 30), 1), 'slump': random.randint(3, 18),
                      'axis': '', 'has_additive': random.random() < 0.3},
        )

        pour_dates = _pour_dates(casting, pours_per_member, ages)
        for p, pour_date in enumerate(pour_dates, start=1):
            pour_name = f'تراک #{p}'
            pour, _ = PourSeries.objects.get_or_create(
                structural_member=member,
                name=pour_name,
                defaults={
                    'sample': sample,
                    'pour_date': pour_date,
                    'concrete_temperature': round(random.uniform(5, 30), 1),
                    'slump': random.randint(3, 18),
                    'axis': random.choice(['محور A', 'محور B', 'محور C', '']),
                    'has_additive': random.random() < 0.3,
                    'truck_number': f'{random.randint(100, 999)}-{random.randint(10, 99)}',
                    'batch_number': str(random.randint(1000, 9999)),
                    'notes': 'ریز فیک',
                },
            )
            # قالب‌ها
            for age in ages:
                count = random.randint(1, 2) if random.random() < 0.3 else 1
                for i in range(count):
                    outcome = decide_mold_outcome(pour_date, age, done_rate, overdue_rate)
                    deadline = pour_date + timedelta(days=age)
                    identifier = generate_mold_identifier(member_name, age, pour_name)
                    if i:
                        identifier = f'{identifier}-{i + 1}'
                    Mold.objects.get_or_create(
                        pour_series=pour,
                        age_in_days=age,
                        sample_identifier=identifier,
                        defaults={
                            'mass': round(random.uniform(7.5, 8.4), 2),
                            'breaking_load': outcome['breaking_load'],
                            'failure_type': random.choice(['پرت سنجاقی', 'مخروطی', 'قطری', 'موضعی', 'لایه‌ای', '']) if outcome['status'] in ('completed', 'rejected') else '',
                            'test_notes': 'نتیجه ثبت‌شده فیک' if outcome['status'] in ('completed', 'rejected') else '',
                            'status': outcome['status'],
                            'priority': random.choices(['low', 'medium', 'high', 'urgent'], weights=[1, 5, 3, 1])[0],
                            'technician': random.choice(ctx['techs']) if random.random() < 0.7 else None,
                            'completed_at': outcome['completed_at'],
                            'deadline': deadline,
                        },
                    )
                    molds_created += 1
    return molds_created


def _pour_dates(casting, count, ages):
    """توزیع تاریخ ریز بتن‌ها برای پوشش موعدهای دیرکرد/امروز/آینده."""
    dates = []
    if count >= 1 and ages:
        # بزرگ‌ترین سن → سررسید امروز
        dates.append(NOW - timedelta(days=min(max(ages), 90)))
    if count >= 2 and ages:
        # ریز کوتاه‌مدت → دیرکرد برای سن‌های کوچک
        dates.append(casting + timedelta(days=random.randint(1, 5)))
    while len(dates) < count:
        # ریزهای آینده
        dates.append(NOW + timedelta(days=random.randint(1, 60)))
    random.shuffle(dates)
    return dates[:count]


# ---------------------------------------------------------------------------
# لایه‌های تکمیلی: آزمون، درخواست، عمل‌آوری، گزارش، مالی، اعلان، تیکت
# ---------------------------------------------------------------------------

def create_tests(project, ctx):
    test_type = TestType.objects.filter(code='MOCK-COMPRESSION').first()
    press = Equipment.objects.filter(code__startswith='MOCK-PRESS').first()
    if not test_type or not press:
        return 0
    molds = Mold.objects.filter(pour_series__structural_member__project=project)
    done = [m for m in molds if m.is_done][:40]
    planned = [m for m in molds if not m.is_done and m.deadline >= NOW][:25]
    created = 0

    for m in done:
        approved = random.random() < 0.85
        TestExecution.objects.create(
            sample=m.pour_series.sample,
            test_type=test_type,
            machine=press,
            operator=random.choice(ctx['techs']),
            start_time=m.completed_at or (NOW - timedelta(days=random.randint(1, 20))),
            finish_time=(m.completed_at or NOW) + timedelta(hours=1),
            temperature=round(random.uniform(18, 28), 1),
            humidity=round(random.uniform(40, 70), 1),
            result=m.breaking_load if m.breaking_load else round(random.uniform(25, 48), 1),
            result_status='approved' if approved else random.choice(['pending', 'rejected']),
            status='completed',
            approved_by=ctx['qm'] if approved else None,
            approved_at=NOW - timedelta(days=random.randint(0, 5)) if approved else None,
            notes='نتیجه آزمون فشاری فیک',
        )
        created += 1

    for m in planned:
        TestExecution.objects.create(
            sample=m.pour_series.sample,
            test_type=test_type,
            machine=press,
            operator=random.choice(ctx['techs']),
            start_time=m.deadline,
            finish_time=None,
            temperature=round(random.uniform(18, 28), 1),
            humidity=round(random.uniform(40, 70), 1),
            result=None,
            result_status='pending',
            status=random.choice(['planned', 'in_progress']),
            notes='آزمون برنامه‌ریزی‌شده فیک',
        )
        created += 1
    return created


def create_requests(project, ctx, test_types):
    statuses = ['draft', 'submitted', 'approved', 'rejected', 'in_progress', 'completed', 'cancelled']
    created = 0
    for _ in range(random.randint(1, 4)):
        LabRequest.objects.create(
            project=project,
            priority=random.choice(['low', 'medium', 'high', 'urgent']),
            due_date=NOW + timedelta(days=random.randint(-5, 60)),
            requested_by=random.choice(ctx['techs'] + [ctx['eng']]),
            approved_by=ctx['qm'] if random.random() < 0.5 else None,
            status=random.choice(statuses),
            comments='درخواست آزمایشگاهی فیک',
        ).requested_tests.set(pick(test_types, random.randint(1, 3)))
        created += 1
    return created


def create_curing(project, ctx, samples, tanks):
    created = 0
    for s in pick(samples, min(len(samples), 15)):
        tank = random.choice(tanks)
        exited = random.random() < 0.6
        CuringRecord.objects.create(
            tank=tank,
            sample=s,
            entry_date=s.casting_date or (NOW - timedelta(days=random.randint(1, 30))),
            exit_date=(NOW - timedelta(days=random.randint(1, 5))) if exited else None,
            operator=random.choice(ctx['techs']),
            notes='رکورد عمل‌آوری فیک',
        )
        created += 1
    return created


def create_reports(project, ctx, samples):
    created = 0
    for i in range(random.randint(1, 2)):
        status = random.choice(['draft', 'reviewed', 'approved', 'rejected'])
        report = Report.objects.create(
            project=project,
            sample=random.choice(samples) if samples else None,
            title=f'گزارش فیک {project.project_name} ({i + 1})',
            status=status,
            created_by=ctx['lab_user'],
            reviewed_by=ctx['qm'] if status in ('reviewed', 'approved') else None,
            approved_by=ctx['qm'] if status == 'approved' else None,
            reviewed_at=NOW - timedelta(days=2) if status in ('reviewed', 'approved') else None,
            approved_at=NOW - timedelta(days=1) if status == 'approved' else None,
            description='نتایج آزمایش‌های فیک',
        )
        ReportRevision.objects.create(report=report, version=1, changed_by=ctx['lab_user'], notes='نسخه اولیه فیک')
        created += 1
    return created


def create_financials(project, ctx):
    descriptions = [('income', 'پیش‌پرداخت قرارداد'), ('income', 'پرداخت مرحله دوم'), ('income', 'پرداخت نهایی'),
                    ('expense', 'خرید مصالح آزمایشگاهی'), ('expense', 'حقوق پرسنل'), ('expense', 'هزینه حمل نمونه')]
    created = 0
    for t, desc in random.choices(descriptions, k=random.randint(2, 6)):
        Transaction.objects.create(
            project=project,
            type=t,
            description=desc,
            amount=random.randint(5, 500) * 10 ** 6,
            date=NOW - timedelta(days=random.randint(1, 120)),
            category=random.choice(['labor', 'material', 'equipment', 'transport', 'testing', 'consulting', 'other']),
            method=random.choice(['cash', 'bank', 'check']),
            is_settled=random.random() < 0.8,
            notes='تراکنش فیک',
        )
        created += 1
    return created


def create_notifications(project, ctx, samples):
    ntypes = ['sample_ready', 'late_test', 'equipment_calibration', 'report_approved',
              'report_reviewed', 'project_update', 'general']
    created = 0
    for _ in range(random.randint(1, 4)):
        user = random.choice([ctx['lab_user'], *ctx['techs']])
        s = random.choice(samples) if samples else None
        Notification.objects.create(
            user=user,
            ntype=random.choice(ntypes),
            title=f'[فیک] {project.project_name} — اعلان آزمایشگاهی',
            message=f'اعلان فیک برای نمونه {s.code if s else "—"}',
            link=f'/samples/{s.id}/' if s else '/projects',
            is_read=random.random() < 0.5,
            created_at=NOW - timedelta(days=random.randint(0, 10)),
        )
        created += 1
    return created


def create_tickets(ctx):
    created = 0
    for _ in range(8):
        t = Ticket.objects.create(
            title='تیکت فیک آزمایشگاهی',
            user=random.choice([ctx['lab_user'], *ctx['techs'], ctx['qm'], ctx['eng']]),
            status=random.choice(['open', 'in_progress', 'closed']),
            priority=random.choice(['low', 'medium', 'high']),
        )
        TicketMessage.objects.create(ticket=t, user=ctx['lab_user'], message='پیام فیک تیکت')
        created += 1
    return created


# ---------------------------------------------------------------------------
# پروژه‌ها و اجرا
# ---------------------------------------------------------------------------

def create_project(fctx, title, file_no, status, floors, members, pours, ages,
                   done_rate, overdue_rate, priority=None, empty=False, samples_only=False,
                   urgent_ratio=0.0):
    project, _ = Project.objects.get_or_create(
        file_number=file_no,
        defaults={
            'owner': fctx['lab'],
            'project_name': title,
            'client_name': 'کارفرمای فیک',
            'client_phone_number': '021-0000000',
            'supervisor_name': 'ناظر فیک',
            'supervisor_phone_number': '021-0000000',
            'requester_name': 'درخواست‌دهنده فیک',
            'requester_phone_number': '021-0000000',
            'municipality_zone': f'منطقه {random.randint(1, 22)}',
            'address': 'تهران، بزرگراه حکیم',
            'project_usage_type': random.choice(['مسکونی', 'تجاری', 'اداری', 'بیمارستانی', 'پارکینگ']),
            'floor_count': floors,
            'occupied_area': random.randint(500, 50000),
            'contract_price': random.randint(5, 300) * 10 ** 9,
            'client': random.choice(fctx['clients']),
            'factory': random.choice(fctx['factories']),
            'contractor_name': 'پیمانکار فیک',
            'consultant_name': 'مشاور فیک',
            'contract_number': f'CON-MOCK-{file_no}',
            'start_date': TODAY - timedelta(days=random.randint(30, 400)),
            'end_date': None if status == 'cancelled' else TODAY + timedelta(days=random.randint(-10, 300)),
            'status': status,
            'priority': priority or random.choice(['low', 'medium', 'high', 'urgent']),
            'responsible_engineer': 'مهندس مسئول فیک',
            'created_by': fctx['lab_user'],
            'notes': 'پروژه فیک',
        },
    )
    ProjectSettings.objects.get_or_create(
        project=project,
        defaults={'default_mold_ages': ages, 'default_mold_count': 1,
                  'pour_name_prefix': 'Truck', 'member_name_prefix': 'Member',
                  'use_auto_numbering': True, 'next_pour_number': 1, 'next_member_number': 1},
    )
    molds = build_hierarchy(project, fctx, members, pours, ages, done_rate, overdue_rate,
                            empty=empty, samples_only=samples_only)
    samples = list(Sample.objects.filter(project=project))
    test_types = list(TestType.objects.filter(is_active=True))

    stats = {
        'molds': molds,
        'tests': create_tests(project, fctx),
        'requests': create_requests(project, fctx, test_types),
        'curing': create_curing(project, fctx, samples, fctx['tanks']),
        'reports': create_reports(project, fctx, samples),
        'financials': create_financials(project, fctx),
        'notifications': create_notifications(project, fctx, samples),
    }
    if urgent_ratio:
        # برخی قالب‌های فوری در پروژه
        urgent_molds = Mold.objects.filter(pour_series__structural_member__project=project).order_by('?')[:int(molds * urgent_ratio)]
        for m in urgent_molds:
            if not m.is_done:
                m.priority = 'urgent'
                m.save(update_fields=['priority'])
    return project, stats


def force_edge_cases(fctx):
    """اعمال اجباری سناریوهای نادر برای پوشش کامل همه حالات ممکن."""
    # نمونه لغو شده
    sample = Sample.objects.filter(project__file_number__startswith='MOCK').exclude(status='cancelled').first()
    if sample:
        sample.status = 'cancelled'
        sample.save(update_fields=['status'])
    # درخواست با وضعیت «رد شده»
    if not LabRequest.objects.filter(project__file_number__startswith='MOCK', status='rejected').exists():
        p = Project.objects.filter(file_number__startswith='MOCK').exclude(status='cancelled').first()
        if p:
            lr = LabRequest.objects.create(
                project=p, priority='medium', status='rejected', comments='درخواست ردشده فیک',
                requested_by=fctx['lab_user'],
            )
            lr.requested_tests.set(TestType.objects.filter(is_active=True)[:1])
    # اعلان «تأیید گزارش»
    if not Notification.objects.filter(ntype='report_approved', title__startswith='[فیک]').exists():
        Notification.objects.create(
            user=fctx['qm'], ntype='report_approved',
            title='[فیک] گزارش تأیید شد',
            message='گزارش آزمایشگاهی تأیید و امضا شد', link='/reports', is_read=False,
        )


def run():
    if is_clear_mode():
        clear_mock()

    log(clr('لایه پایه (کاربران، آزمایشگاه، کارخانه، مشتری، کاتالوگ، دستگاه)...'))
    fctx = create_foundation()

    count = project_count()
    # قالب پروژه: (عنوان، فایل، وضعیت، طبقات، عضو، ریز، سن، نرخ انجام، نرخ دیرکرد، اولویت)
    specs = [
        ('برج فیک آسمان ۱۰۰', 'MOCK-001', 'active', 30, 14, 4, [7, 14, 28, 56], 0.45, 0.3, 'high'),
        ('مجتمع فیک تجاری ب', 'MOCK-002', 'active', 6, 10, 3, [7, 14, 28], 0.55, 0.15, 'urgent'),
        ('ساختمان فیک اداری ج', 'MOCK-003', 'active', 8, 8, 3, [7, 14, 28], 0.5, 0.2, 'medium'),
        ('پروژه فیک در حال تکمیل', 'MOCK-004', 'active', 7, 7, 2, [7, 14, 28], 0.9, 0.05, 'medium'),
        ('پروژه فیک متوقف', 'MOCK-005', 'on_hold', 5, 5, 2, [7, 14, 28], 0.3, 0.4, 'low'),
        ('پروژه فیک تکمیل‌شده', 'MOCK-006', 'completed', 6, 6, 2, [7, 14, 28], 1.0, 0.0, 'low'),
        ('پروژه فیک لغوشده', 'MOCK-007', 'cancelled', 4, 3, 1, [7, 14], 0.2, 0.3, 'low'),
        ('پروژه فیک بدون داده', 'MOCK-008', 'active', 3, 0, 0, [7, 14, 28], 0.0, 0.0, 'medium'),
        ('پروژه فیک فقط نمونه', 'MOCK-009', 'active', 4, 4, 0, [7, 14, 28], 0.0, 0.0, 'medium'),
        ('پروژه فیک کوچک', 'MOCK-010', 'active', 2, 2, 2, [7, 14], 0.4, 0.2, 'low'),
        ('برج فیک دوقلوی شرق', 'MOCK-011', 'active', 25, 12, 4, [7, 14, 28, 56, 90], 0.5, 0.25, 'high'),
        ('پروژه فیک بیمارستانی', 'MOCK-012', 'active', 9, 9, 3, [7, 14, 28], 0.6, 0.1, 'urgent'),
    ]
    random.shuffle(specs)
    specs = specs[:count]

    total_molds = 0
    projects_created = 0
    grand = {k: 0 for k in ['molds', 'tests', 'requests', 'curing', 'reports', 'financials', 'notifications']}

    for title, file_no, status, floors, members, pours, ages, done, overdue, priority in specs:
        empty = members == 0
        samples_only = members > 0 and pours == 0
        project, stats = create_project(
            fctx, title, file_no, status, floors, members, pours, ages, done, overdue,
            priority=priority, empty=empty, samples_only=samples_only,
            urgent_ratio=0.25 if priority in ('high', 'urgent') else 0.05,
        )
        total_molds += stats['molds']
        projects_created += 1
        for k in grand:
            grand[k] += stats[k]
        log(f'  ✓ {project.project_name}: {stats["molds"]} قالب، {stats["tests"]} آزمون، '
            f'{stats["requests"]} درخواست، {stats["reports"]} گزارش')

    create_tickets(fctx)
    force_edge_cases(fctx)

    # لاگ فعالیت
    ActivityLog.objects.create(user=fctx['lab_user'], action='create', content_type='api.mock_data',
                               object_repr='[فیک] ساخت داده‌های آزمایشی', new_value={'count': count})

    print(clr('=' * 58))
    print(clr(f'پروژه‌ها: {projects_created}'))
    print(clr(f'قالب‌ها: {total_molds}'))
    print(clr(f'کاربران فیک: {User.objects.filter(username__startswith=MOCK_USER_PREFIX).count()}'))
    print(clr('داده‌های فیک با موفقیت ساخته شدند.'))


if __name__ == '__main__':
    run()
