import os
from flask import Flask, render_template, jsonify
from flask_sqlalchemy import SQLAlchemy

app = Flask(__name__)
os.makedirs(app.instance_path, exist_ok=True)
# 本地开发使用 SQLite；部署到阿里云 MySQL 时改为：
# app.config['SQLALCHEMY_DATABASE_URI'] = 'mysql+pymysql://用户名:密码@localhost:3306/yaoban?charset=utf8mb4'
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///yaoban.db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
db = SQLAlchemy(app)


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
]

FOOD_FOOD_SEED = [
    ('菠菜', '豆腐', '传统说法认为草酸与钙结合影响吸收，建议焯水后分开食用。'),
    ('蜂蜜', '葱', '传统民间认为不宜同食，肠胃敏感者建议间隔食用。'),
    ('虾', '富含维生素C食物', '大量同食的传统说法，正常饮食量一般无需过度担心，肠胃敏感者留意。'),
    ('牛奶', '巧克力', '传统说法认为影响消化吸收，建议间隔食用。'),
    ('萝卜', '人参', '传统认为萝卜会削弱人参补益作用，服用补品期间避免同食。'),
    ('柿子', '螃蟹', '传统认为同食易引起胃部不适、腹胀，肠胃弱者尤其注意。'),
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


if __name__ == '__main__':
    app.run(debug=True)