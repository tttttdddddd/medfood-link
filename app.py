import os
import random
import time
import re
import logging
from logging.handlers import TimedRotatingFileHandler
from flask import Flask, render_template, jsonify, request, g
from flask_sqlalchemy import SQLAlchemy

app = Flask(__name__)

# 密钥从环境变量读取；未设置时生成随机值（重启后会话失效，仅限本地兜底）
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY') or os.urandom(24).hex()

# 数据库连接：默认本地 SQLite；部署 MySQL 时在环境变量 DATABASE_URI 中配置
# 示例：mysql+pymysql://用户名:强密码@127.0.0.1:3306/yaoban?charset=utf8mb4
app.config['SQLALCHEMY_DATABASE_URI'] = os.environ.get(
    'DATABASE_URI', 'sqlite:///yaoban.db')
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

# 生产环境默认关闭调试；仅当 FLASK_DEBUG=1 时开启
app.config['DEBUG'] = os.environ.get('FLASK_DEBUG', '0') == '1'

db = SQLAlchemy(app)

# ---------- 日志：按天轮转，保留 14 天，UTF-8 ----------
def _setup_logging():
    log_dir = os.path.abspath(os.path.join(app.instance_path, '..', 'logs'))
    os.makedirs(log_dir, exist_ok=True)
    fmt = logging.Formatter('%(asctime)s %(levelname)s %(name)s %(message)s')
    file_handler = TimedRotatingFileHandler(
        os.path.join(log_dir, 'yaoban.log'), when='D', interval=1,
        backupCount=14, encoding='utf-8')
    file_handler.setFormatter(fmt)
    file_handler.setLevel(logging.INFO)
    app.logger.addHandler(file_handler)
    app.logger.setLevel(logging.INFO)


_setup_logging()


@app.before_request
def _start_timer():
    g._start = time.time()


@app.after_request
def _security_headers(response):
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['X-Frame-Options'] = 'DENY'
    response.headers['Referrer-Policy'] = 'no-referrer-when-downgrade'
    response.headers['Content-Security-Policy'] = (
        "default-src 'self'; img-src 'self' data:; "
        "style-src 'self' 'unsafe-inline'; script-src 'self'; "
        "font-src 'self'; connect-src 'self'")
    app.logger.info('%s %s -> %s (%.0fms) ip=%s',
                    request.method, request.path, response.status_code,
                    (time.time() - getattr(g, '_start', time.time())) * 1000,
                    request.remote_addr)
    return response


# 1. 药品档案
class Drug(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    category = db.Column(db.String(50))
    spec = db.Column(db.String(100))
    instruction_raw = db.Column(db.Text)


# 2. 说明书分人群解读
class DrugExplain(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    drug_id = db.Column(db.Integer, db.ForeignKey('drug.id'))
    crowd = db.Column(db.String(20))  # child / adult / elder
    explain_text = db.Column(db.Text)


# 3. 收藏
class Collect(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    explain_id = db.Column(db.Integer)


# 4. 药-食物冲突
class DrugFoodConflict(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    drug_name = db.Column(db.String(100))
    food_name = db.Column(db.String(100))
    risk = db.Column(db.Text)


# 5. 食-食冲突
class FoodFoodConflict(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    food1 = db.Column(db.String(100))
    food2 = db.Column(db.String(100))
    risk = db.Column(db.Text)


# 6. 用户提交、待管理员审核的补充建议
class PendingSuggestion(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    type = db.Column(db.String(20))        # drug_food / food_food
    item_a = db.Column(db.String(100))     # 药名 或 食物1
    item_b = db.Column(db.String(100))     # 食物 或 食物2
    note = db.Column(db.Text)              # 用户补充说明
    status = db.Column(db.String(20), default='pending')  # pending / approved / rejected
    created_at = db.Column(db.DateTime, default=db.func.now())


# 7. 绑定的家人（子女）联系方式
class FamilyContact(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(50), nullable=False)
    phone = db.Column(db.String(20), nullable=False)
    relation = db.Column(db.String(20))  # 子女 / 配偶 / 其他
    created_at = db.Column(db.DateTime, default=db.func.now())


# 8. 提醒 / 短信发送留痕
class SmsLog(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    phone = db.Column(db.String(20))
    contact_name = db.Column(db.String(50))
    content = db.Column(db.Text)
    status = db.Column(db.String(20), default='mock')  # sent / mock / failed
    detail = db.Column(db.Text)
    created_at = db.Column(db.DateTime, default=db.func.now())

DRUG_FOOD_SEED = [
    ('苯磺酸氨氯地平片', '西柚 / 葡萄柚', '西柚（葡萄柚）可能升高降压药血药浓度，应避免同服西柚汁。'),
    ('苯磺酸氨氯地平片', '酒类', '饮酒易致血压波动，服用降压药期间应忌酒。'),
    ('苯磺酸氨氯地平片', '高盐腌制食物', '高盐饮食会削弱降压效果，建议清淡少盐。'),
    ('藿香正气水', '含酒精饮品', '本品本身含乙醇，服药期间不得再饮酒。'),
    ('藿香正气水', '头孢类药物', '与头孢类同服可能引发双硫仑样反应，严禁同服。'),
    ('藿香正气水', '辛辣生冷油腻食物', '服药期间忌辛辣、生冷、油腻食物。'),
    ('布洛芬缓释胶囊', '酒类', '与酒同服会加重胃肠和肾脏负担，应忌酒。'),
    ('布洛芬缓释胶囊', '浓咖啡', '咖啡刺激胃黏膜，空腹慎用，建议饭后服用。'),
    ('布洛芬缓释胶囊', '辛辣刺激食物', '避免辛辣刺激食物，建议饭后服用。'),
    ('钙片', '菠菜', '菠菜草酸会影响钙吸收，建议间隔 1～2 小时再吃。'),
    ('钙片', '浓茶', '浓茶鞣酸会影响钙吸收，建议间隔饮用。'),
    ('钙片', '高纤维食物', '高纤维食物可能影响钙吸收，建议间隔食用。'),
    ('二甲双胍', '含糖饮料', '降糖期间应控制精制糖，避免含糖饮料。'),
    ('二甲双胍', '高糖甜点', '避免高糖甜点，按医嘱控制主食与糖分。'),
    ('二甲双胍', '酒类', '饮酒可能引发低血糖，需避免。'),
    ('二甲双胍', '蜂蜜', '降糖期间应控制甜食，蜂蜜含糖量较高，建议少量并计入当日糖分。'),
]

FOOD_FOOD_SEED = [
    ('菠菜', '豆腐', '传统说法认为草酸与钙结合影响吸收，建议焯水后分开食用。'),
    ('蜂蜜', '葱', '传统民间认为不宜同食，肠胃敏感者建议间隔食用。'),
    ('虾', '富含维生素C食物', '大量同食的传统说法，正常饮食量一般无需过度担心，肠胃敏感者留意。'),
    ('牛奶', '巧克力', '传统说法认为影响消化吸收，建议间隔食用。'),
    ('萝卜', '人参', '传统认为萝卜会削弱人参补益作用，服用补品期间避免同食。'),
    ('柿子', '螃蟹', '传统认为同食易引起胃部不适、腹胀，肠胃弱者尤其注意。'),
    ('黄瓜', '西红柿', '传统说法认为黄瓜中的分解酶会破坏西红柿的维生素C，建议分开食用。'),
    ('萝卜', '木耳', '传统说法认为萝卜与木耳同食可能引起皮肤不适，过敏体质者尤其留意。'),
    ('豆腐', '蜂蜜', '民间说法认为同食易引起腹泻，肠胃敏感者建议间隔食用。'),
    ('牛奶', '橙子', '传统说法认为酸性水果与牛奶同食影响消化吸收，建议间隔食用。'),
    ('鸡蛋', '豆浆', '传统说法认为同食会影响蛋白质消化吸收，建议间隔食用。'),
    ('螃蟹', '海带', '二者偏寒凉，肠胃虚寒者不宜一次性大量同食。'),
]

EXPLAIN_SEED = [
    ('child', '儿童一般不使用此类降压药；如确为儿童用药，必须由儿科医生按年龄、体重确定剂量，不可套用成人量。'),
    ('adult', '通常成人一次 5mg，每日 1 次，固定时间服用；饭前饭后均可，具体以医生或药师交代为准。'),
    ('elder', '老年人肝肾功能偏弱，建议从小剂量起始更稳妥；留意头晕、脚踝水肿，起身放慢，定期监测血压，不适及时就医。'),
]


def seed_data():
    if not Drug.query.first():
        drug = Drug(name='苯磺酸氨氯地平片', category='降压药 · 处方药', spec='5mg × 7 片/板 × 2 板',
                    instruction_raw='通常成人一次 5mg，每日 1 次。')
        db.session.add(drug)
        db.session.flush()
        for crowd, text in EXPLAIN_SEED:
            db.session.add(DrugExplain(drug_id=drug.id, crowd=crowd, explain_text=text))
    if not DrugFoodConflict.query.first():
        for drug, food, risk in DRUG_FOOD_SEED:
            db.session.add(DrugFoodConflict(drug_name=drug, food_name=food, risk=risk))
    if not FoodFoodConflict.query.first():
        for a, b, risk in FOOD_FOOD_SEED:
            db.session.add(FoodFoodConflict(food1=a, food2=b, risk=risk))
    db.session.commit()


with app.app_context():
    db.create_all()
    seed_data()


@app.route('/')
def index():
    return render_template('base.html')


@app.route('/api/drug-foods')
def api_drug_foods():
    rows = DrugFoodConflict.query.all()
    return jsonify([{'drug': r.drug_name, 'food': r.food_name, 'risk': r.risk} for r in rows])


@app.route('/api/food-foods')
def api_food_foods():
    rows = FoodFoodConflict.query.all()
    return jsonify([{'food1': r.food1, 'food2': r.food2, 'risk': r.risk} for r in rows])


@app.route('/api/medicines')
def api_medicines():
    rows = Drug.query.all()
    return jsonify([{'id': r.id, 'name': r.name, 'category': r.category, 'spec': r.spec} for r in rows])


@app.route('/api/explains/<int:drug_id>')
def api_explains(drug_id):
    rows = DrugExplain.query.filter_by(drug_id=drug_id).all()
    return jsonify([{'crowd': r.crowd, 'text': r.explain_text} for r in rows])


def _fmt_time(dt):
    return dt.strftime('%Y-%m-%d %H:%M') if dt else ''


@app.route('/api/suggestions', methods=['POST'])
def api_add_suggestion():
    data = request.get_json(silent=True) or {}
    typ = (data.get('type') or '').strip()
    item_a = (data.get('item_a') or '').strip()
    item_b = (data.get('item_b') or '').strip()
    note = (data.get('note') or '').strip()
    if typ not in ('drug_food', 'food_food'):
        return jsonify({'ok': False, 'message': '类型不合法'}), 400
    if not item_a or not item_b:
        return jsonify({'ok': False, 'message': '搭配双方都不能为空'}), 400
    exists = PendingSuggestion.query.filter_by(
        type=typ, item_a=item_a, item_b=item_b, status='pending').first()
    if exists:
        return jsonify({'ok': True, 'message': '该搭配已提交，等待管理员审核', 'id': exists.id})
    row = PendingSuggestion(type=typ, item_a=item_a, item_b=item_b, note=note)
    db.session.add(row)
    db.session.commit()
    return jsonify({'ok': True, 'message': '已提交，等待管理员审核', 'id': row.id})


@app.route('/api/admin/suggestions')
def api_admin_suggestions():
    status = request.args.get('status')
    query = PendingSuggestion.query
    if status:
        query = query.filter_by(status=status)
    rows = query.order_by(PendingSuggestion.created_at.desc()).all()
    return jsonify([{
        'id': r.id,
        'type': r.type,
        'item_a': r.item_a,
        'item_b': r.item_b,
        'note': r.note or '',
        'status': r.status,
        'created_at': _fmt_time(r.created_at)
    } for r in rows])


@app.route('/api/admin/suggestions/<int:sid>/approve', methods=['POST'])
def api_approve_suggestion(sid):
    row = PendingSuggestion.query.get(sid)
    if not row:
        return jsonify({'ok': False, 'message': '记录不存在'}), 404
    if row.status != 'pending':
        return jsonify({'ok': False, 'message': '该建议已处理过'})
    risk = row.note or '管理员审核后补充的搭配提醒，请以医生或药师意见为准。'
    if row.type == 'drug_food':
        db.session.add(DrugFoodConflict(drug_name=row.item_a, food_name=row.item_b, risk=risk))
    else:
        db.session.add(FoodFoodConflict(food1=row.item_a, food2=row.item_b, risk=risk))
    row.status = 'approved'
    db.session.commit()
    return jsonify({'ok': True, 'message': '已通过并加入知识库'})


@app.route('/api/admin/suggestions/<int:sid>/reject', methods=['POST'])
def api_reject_suggestion(sid):
    row = PendingSuggestion.query.get(sid)
    if not row:
        return jsonify({'ok': False, 'message': '记录不存在'}), 404
    if row.status != 'pending':
        return jsonify({'ok': False, 'message': '该建议已处理过'})
    row.status = 'rejected'
    db.session.commit()
    return jsonify({'ok': True, 'message': '已驳回'})


# ---------- 家人绑定与漏服短信 ----------
SMS_PROVIDER = os.environ.get('SMS_PROVIDER', 'aliyun')
ALIYUN_SMS_AK_ID = os.environ.get('ALIYUN_SMS_ACCESS_KEY_ID', '')
ALIYUN_SMS_AK_SECRET = os.environ.get('ALIYUN_SMS_ACCESS_KEY_SECRET', '')
ALIYUN_SMS_SIGN = os.environ.get('ALIYUN_SMS_SIGN_NAME', '')
ALIYUN_SMS_TEMPLATE = os.environ.get('ALIYUN_SMS_TEMPLATE_CODE', '')


def _sms_configured():
    return all([ALIYUN_SMS_AK_ID, ALIYUN_SMS_AK_SECRET, ALIYUN_SMS_SIGN, ALIYUN_SMS_TEMPLATE])


def send_sms(phone, contact_name, content):
    """发送提醒短信：凭证齐全且 SDK 可用时走阿里云短信，否则降级为本地留痕。"""
    if not re.match(r'^1\d{10}$', phone or ''):
        return {'ok': False, 'status': 'failed', 'message': '手机号格式不合法'}
    if _sms_configured():
        try:
            from alibabacloud_dysmsapi20170525.client import Client
            from alibabacloud_tea_openapi import models as open_api_models
            cfg = open_api_models.Config(
                access_key_id=ALIYUN_SMS_AK_ID,
                access_key_secret=ALIYUN_SMS_AK_SECRET,
                endpoint='dysmsapi.aliyuncs.com')
            client = Client(cfg)
            from alibabacloud_dysmsapi20170525 import models as sms_models
            req = sms_models.SendSmsRequest(
                phone_numbers=phone,
                sign_name=ALIYUN_SMS_SIGN,
                template_code=ALIYUN_SMS_TEMPLATE,
                template_param='{"name": "%s", "drug": "%s"}' % (contact_name, content))
            client.send_sms(req)
            return {'ok': True, 'status': 'sent', 'message': '短信已发送'}
        except Exception as e:
            return {'ok': False, 'status': 'failed', 'message': '短信发送失败：%s' % e}
    return {'ok': True, 'status': 'mock', 'message': '未配置真实短信凭证，已在本地留痕（演示模式）'}


# 绑定验证码：内存暂存 5 分钟有效；未接短信时为演示模式
_SMS_CODES = {}


@app.route('/api/family/send-code', methods=['POST'])
def api_family_send_code():
    data = request.get_json(silent=True) or {}
    phone = (data.get('phone') or '').strip()
    if not re.match(r'^1\d{10}$', phone):
        return jsonify({'ok': False, 'message': '手机号格式不正确（11 位手机号）'}), 400
    code = str(random.randint(100000, 999999))
    _SMS_CODES[phone] = {'code': code, 'expire': time.time() + 300}
    if _sms_configured():
        # 预留：接入验证码专用短信模板后，在此把验证码发到家人手机
        send_sms(phone, '家人绑定', '您的绑定验证码是 %s，5 分钟内有效。' % code)
        return jsonify({'ok': True, 'message': '验证码已发送', 'demoCode': ''})
    return jsonify({'ok': True, 'message': '演示模式：验证码已生成（未接入真实短信）', 'demoCode': code})


@app.route('/api/family', methods=['GET'])
def api_family_list():
    rows = FamilyContact.query.order_by(FamilyContact.id.asc()).all()
    return jsonify([{'id': r.id, 'name': r.name, 'phone': r.phone, 'relation': r.relation or ''} for r in rows])


@app.route('/api/family', methods=['POST'])
def api_family_save():
    data = request.get_json(silent=True) or {}
    name = (data.get('name') or '').strip()
    phone = (data.get('phone') or '').strip()
    relation = (data.get('relation') or '').strip()
    if not name:
        return jsonify({'ok': False, 'message': '请填写家人称呼'}), 400
    if not re.match(r'^1\d{10}$', phone):
        return jsonify({'ok': False, 'message': '手机号格式不正确（11 位手机号）'}), 400
    code = (data.get('code') or '').strip()
    stored = _SMS_CODES.get(phone)
    if not stored or stored['code'] != code or stored['expire'] < time.time():
        return jsonify({'ok': False, 'message': '验证码错误或已过期，请重新获取'}), 400
    _SMS_CODES.pop(phone, None)
    contact = FamilyContact.query.filter_by(phone=phone).first()
    if contact:
        contact.name, contact.relation = name, relation
    else:
        contact = FamilyContact(name=name, phone=phone, relation=relation)
        db.session.add(contact)
    db.session.commit()
    return jsonify({'ok': True, 'message': '家人联系方式已保存', 'id': contact.id})


@app.route('/api/family/<int:cid>', methods=['DELETE'])
def api_family_delete(cid):
    row = FamilyContact.query.get(cid)
    if row:
        db.session.delete(row)
        db.session.commit()
    return jsonify({'ok': True})


@app.route('/api/family/logs')
def api_family_logs():
    rows = SmsLog.query.order_by(SmsLog.created_at.desc()).limit(50).all()
    return jsonify([{'id': r.id, 'phone': r.phone, 'contact_name': r.contact_name,
                     'content': r.content, 'status': r.status, 'detail': r.detail or '',
                     'created_at': _fmt_time(r.created_at)} for r in rows])


@app.route('/api/reminder/notify-missed', methods=['POST'])
def api_notify_missed():
    data = request.get_json(silent=True) or {}
    drug_name = (data.get('drug') or '正在服用的药').strip()
    med_time = (data.get('time') or '').strip()
    contacts = FamilyContact.query.all()
    if not contacts:
        return jsonify({'ok': False, 'message': '尚未绑定家人，无法发送漏服提醒', 'sent': 0}), 200
    when = med_time or '今天'
    content = '家人提醒：老人原定 %s 服用「%s」尚未确认，请留意联系。' % (when, drug_name)
    sent = 0
    for c in contacts:
        res = send_sms(c.phone, c.name, content)
        db.session.add(SmsLog(phone=c.phone, contact_name=c.name, content=content,
                              status=res['status'], detail=res.get('message', '')))
        if res['ok']:
            sent += 1
    db.session.commit()
    return jsonify({'ok': True, 'message': '已通知 %d 位家人' % sent, 'sent': sent})

@app.route('/admin/suggestions')
def admin_suggestions():
    return render_template('admin.html')


if __name__ == '__main__':
    app.run(host='127.0.0.1', port=5000, debug=app.config['DEBUG'])
