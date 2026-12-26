using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Windows.Forms;

// Run the actual tray context against a disposable local collector. No real usage data.
internal static class Recovery {
    [System.Runtime.InteropServices.DllImport("user32.dll")]
    static extern IntPtr SendMessage(IntPtr target,int msg,IntPtr w,IntPtr l);
    static object Read(object obj,string key){
        return obj.GetType().GetField(key,BindingFlags.Instance|BindingFlags.NonPublic).GetValue(obj);
    }
    [STAThread] static int Main(){
        Application.SetUnhandledExceptionMode(UnhandledExceptionMode.ThrowException);
        Environment.SetEnvironmentVariable("LOCALAPPDATA",Path.Combine(Application.StartupPath,"profile"));
        using(var context=new TrayApplicationContext())
        using(var tick=new Timer{Interval=100}){
            var dashboard=(DashboardWindow)context.MainForm;
            var pets=(PetWindow)Read(context,"pets");
            var elapsed=Stopwatch.StartNew();
            int starts=0,stops=0;
            bool sawFirst=false,sawReconnect=false,sawRestart=false,sawWake=false,sawTimeout=false;
            long awakeAt=0;
            dashboard.Started+=delegate(Uri url){if(url==null)stops++;else starts++;};
            tick.Tick+=delegate{
                var current=(Scene)Read(pets,"scene");
                if(current!=null&&pets.Visible){
                    if(current.packsVersion==11)sawFirst=true;
                    if(current.packsVersion==12&&!sawReconnect){
                        sawReconnect=true;
                        SendMessage(dashboard.Handle,0x0218,(IntPtr)4,IntPtr.Zero);
                        if(pets.Visible||Read(pets,"surface")!=null||Read(context,"client")!=null)
                            throw new Exception("sleep left active resources");
                        SendMessage(dashboard.Handle,0x0218,(IntPtr)18,IntPtr.Zero);
                        SendMessage(dashboard.Handle,0x0218,(IntPtr)7,IntPtr.Zero);
                    }
                    if(current.packsVersion==13&&!sawWake){
                        sawWake=true;awakeAt=elapsed.ElapsedMilliseconds;
                        SendMessage(pets.Handle,0x007e,(IntPtr)32,IntPtr.Zero);
                    }
                    if(current.packsVersion==14&&elapsed.ElapsedMilliseconds-awakeAt>=44000)sawTimeout=true;
                    if(current.packsVersion==21)sawRestart=true;
                }
                if((stops==4&&!(bool)Read(dashboard,"recovering"))||elapsed.Elapsed.TotalSeconds>90)dashboard.Quit();
            };
            tick.Start();
            Application.Run(context);
            Console.WriteLine("Starts {0}, stops {1}, first frame {2}, SSE reconnect {3}, new process {4}",starts,stops,sawFirst,sawReconnect,sawRestart);
            Console.WriteLine("Resume {0}, silent stream timeout {1}",sawWake,sawTimeout);
            return starts==4&&stops==4&&sawFirst&&sawReconnect&&sawRestart&&sawWake&&sawTimeout?0:1;
        }
    }
}
