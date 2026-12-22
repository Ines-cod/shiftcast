"""Train a Poisson GLM on simulated requests and export coefficients and a regression test grid."""
import json
from pathlib import Path
import numpy as np

ZONES = ["City Centre", "Airport", "Kimironko", "Nyamirambo"]
DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
WEATHER = ["Dry", "Light rain", "Heavy rain"]
OUT = Path(__file__).parent / "docs" / "model.json"


def design(z, d, w, h):
    # One intercept per zone-hour, plus day, weather and weekend-hour effects.
    x = np.zeros(128)
    x[24*z+h] = 1
    if d:
        x[95+d] = 1
    if w:
        x[101+w] = 1
    if d >= 5:
        x[104+h] = 1
    return x


def simulate():
    rng = np.random.default_rng(71)
    rows = []
    for day in range(182):
        d = day % 7
        shock = rng.lognormal(-.005, .1)
        for h in range(24):
            w = rng.choice(3, p=[.67, .23, .10])
            for z in range(4):
                def peak(center, width):
                    return np.exp(-.5*((h-center)/width)**2)
                am = peak(8 if d < 5 else 10, 1.6)
                pm = peak(17.5 if d < 5 else 19, 2)
                noon = peak(13, 3)
                night = peak(22, 1.8)
                rates = [10+58*am+80*pm+31*noon, 15+22*am+25*noon+41*night,
                         6+48*am+32*noon+38*pm, 8+44*am+35*pm+24*night]
                mu = rates[z] * [1,.96,.98,1.02,1.15,.91,.74][d]
                mu *= [1,1.17,1.42][w] * shock * (1+.32*night*(d>=4))
                rows.append((day,z,d,int(w),h,int(rng.poisson(mu))))
    return np.array(rows)


def train():
    rows = simulate()
    fit, cal, test = np.split(rows, [126*96, 154*96])
    x = np.stack([design(*r[1:5]) for r in fit])
    y = fit[:,5]
    b = np.zeros(x.shape[1])
    b[:96] = np.log(y.mean())
    # Newton updates on penalised negative log likelihood.
    for _ in range(30):
        mu = np.exp(x @ b)
        step = np.linalg.solve(x.T @ (mu[:,None]*x) + .1*np.eye(len(b)),
                               x.T @ (mu-y) + .1*b)
        b -= step
        if np.max(abs(step)) < 1e-8:
            break
    else:
        raise RuntimeError("GLM did not converge")
    table = np.array([[[[np.exp(design(z,d,w,h) @ b) for h in range(24)]
                         for w in range(3)] for d in range(7)] for z in range(4)]).round(3)

    def predict(data):
        return table[tuple(data[:,1:5].T)]

    pcal = predict(cal)
    q = np.quantile(abs(cal[:,5]-pcal)/np.sqrt(pcal), .90, method="higher").round(4)
    ytest, pred = test[:,5], predict(test)
    baseline = fit[:,5].reshape(18,7,24,4).mean(axis=0)
    naive = baseline[test[:,2],test[:,4],test[:,1]]
    stats = dict(mae=round(abs(ytest-pred).mean(),2),
                 baseline=round(abs(ytest-naive).mean(),2),
                 coverage=round(100*(abs(ytest-pred)<=q*np.sqrt(pred)).mean(),1),
                 train=len(fit), calibration=len(cal), test=len(test))
    # First held-out week, chronological order. No real events are used.
    replay = [[float(round(p,3)),int(y)] for p,y in zip(pred[:672], ytest[:672])]
    obj = dict(version="1.1", coefficients=b.tolist(),zones=ZONES,days=DAYS,weather=WEATHER,
               estimates=table.tolist(),q=float(q),stats=stats,replay=replay)
    OUT.write_text(json.dumps(obj,separators=(",",":"))+"\n")
    print(stats)


if __name__ == "__main__":
    train()
