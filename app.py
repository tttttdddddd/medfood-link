from flask import Flask, render_template, request, redirect, url_for
from flask_sqlalchemy import SQLAlchemy

app = Flask(__name__)
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///instance/yaoban.db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
db = SQLAlchemy(app)

# 1. 药品档案
class Drug(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    category = db.Column(db.String(50))
    instruction_raw = db.Column(db.Text)

# 2. 说明书分人群解读
class DrugExplain(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    drug_id = db.Column(db.Integer, db.ForeignKey('drug.id'))
    crowd = db.Column(db.String(20)) # child / adult / elder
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

with app.app_context():
    db.create_all()

# 路由先写首页
@app.route('/')
def index():
    return render_template('base.html')

if __name__ == '__main__':
    app.run(debug=True)
