import namespace from "./namespace.js";

import "../data/buildings"; //for sake of compatibility
import "../data/classcode"; //for sake of compatibility
import "../data/classes"; //for sake of compatibility
import "./logic";
import "./terraintype";
import "./ambient";
import "./building";
//import "../data/classcode";
//import "./buildingclassdata";
import "../data/buildingcode";
import "./buildingpositioning";
import "./buildings";
import "./buildingstate";
import "./city";
import "./citysrv";
import "./persistence/citystore";
import "./persistence/citypersistence";
import "./persistence/citysync";
import "./config";
import "./construction";
import "./errorcode";
import "./logic";
import "./msgsrv";
import "./resourcecode";
import "./rules";
import "./depositcode";
import "./servicecode";
import "./resources";
import "./terrain";
import "./tileiterator";
import "./tileiteratoraction";
import "./tileiteratorradial";
import "./tiletype";
import "./vtime";
import "./city/citybuildings";
import "./city/citywater";
import "./city/cityroads";
import "./city/citytilesparams";
import "./world/marketsrv";
import "./world/tileparam";
import "./world/tileparams";
import "./world/tileparamsmanager";

export default namespace("Isometrica.Core");
